import { db, emptyData, type Data } from "../model";
import { snapshotSchema, recordSchema } from "./schema";
import {
  applyDelta,
  delta,
  equalRecord,
  flatten,
  importLocalData,
  materialize,
  pendingChanges,
  recordKey,
} from "./records";
import type {
  Account,
  CachedWorkspace,
  Change,
  CloudRecord,
  SyncState,
  SyncStatus,
} from "./types";
type Events = {
  data: (data: Data) => void;
  status: (status: SyncStatus, pending: number) => void;
  error: (message: string) => void;
  conflicts: (records: CloudRecord[]) => void;
};
export class CloudWorkspace {
  readonly key: string;
  private cache: CachedWorkspace;
  private uiData: Data;
  private serial = Promise.resolve();
  private generation = 0;
  private appliedGeneration = 0;
  private busy: Promise<void> | null = null;
  private stopped = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private everLoaded = false;
  constructor(
    readonly account: Account,
    private events: Events,
    private request: typeof fetch = (input, init) =>
      globalThis.fetch(input, init),
  ) {
    this.key = `account:${account.id}`;
    this.cache = {
      id: this.key,
      data: emptyData(),
      sync: { records: [], conflicts: [], importedLocal: false },
    };
    this.uiData = this.cache.data;
  }
  get hasPending() {
    return pendingChanges(this.cache.data, this.state.records).length > 0;
  }
  get hasConflicts() {
    return this.state.conflicts.length > 0;
  }
  get importedLocal() {
    return this.state.importedLocal;
  }
  private get state(): SyncState {
    return this.cache.sync!;
  }
  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const result = this.serial.then(() =>
      db.transaction("rw", db.state, async () => {
        const stored = await db.state.get(this.key);
        if (stored?.sync) this.cache = stored;
        return fn();
      }),
    );
    this.serial = result.then(
      () => {},
      () => {},
    );
    return result;
  }
  private status(status: SyncStatus) {
    if (!this.stopped)
      this.events.status(
        status,
        pendingChanges(this.cache.data, this.state.records).length,
      );
  }
  private async write() {
    await db.state.put(structuredClone(this.cache));
  }
  private emit() {
    if (!this.stopped && this.appliedGeneration === this.generation) {
      this.uiData = structuredClone(this.cache.data);
      this.events.data(structuredClone(this.cache.data));
      this.events.conflicts(structuredClone(this.state.conflicts));
    }
  }
  async start() {
    const stored = await db.state.get(this.key);
    if (stored?.sync) {
      this.cache = stored;
      this.uiData = structuredClone(stored.data);
      this.everLoaded = true;
      this.emit();
    }
    this.status("loading");
    await this.sync();
  }
  stop() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
  }
  private schedule(delay = 350) {
    if (this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.sync();
    }, delay);
  }
  save(next: Data): Promise<void> {
    const changes = delta(this.uiData, next),
      generation = ++this.generation;
    this.uiData = structuredClone(next);
    this.status("syncing");
    return this.enqueue(async () => {
      this.cache.data = applyDelta(this.cache.data, changes, next);
      this.appliedGeneration = generation;
      await this.write();
      this.emit();
    }).then(() => {
      this.schedule();
    });
  }
  async importLocal(local: Data, sourceId: string) {
    if (local.demo)
      throw new Error("Sample workspaces are not imported automatically.");
    await this.save(importLocalData(local, this.uiData, sourceId));
    await this.enqueue(async () => {
      this.state.importedLocal = true;
      await this.write();
    });
  }
  async resolve(choice: "local" | "cloud") {
    await this.enqueue(async () => {
      const base = new Map(this.state.records.map((r) => [recordKey(r), r]));
      for (const r of this.state.conflicts) base.set(recordKey(r), r);
      if (choice === "cloud")
        this.cache.data = applyDelta(this.cache.data, this.state.conflicts);
      this.state.records = [...base.values()];
      this.state.conflicts = [];
      await this.write();
      this.emit();
    });
    this.schedule(0);
  }
  private async ingest(remote: CloudRecord[], acknowledged: Change[] = []) {
    await this.enqueue(async () => {
      const pending = pendingChanges(this.cache.data, this.state.records),
        old = new Map(this.state.records.map((r) => [recordKey(r), r])),
        incoming = new Map(remote.map((r) => [recordKey(r), r])),
        ack = new Map(acknowledged.map((r) => [recordKey(r), r])),
        conflicts: CloudRecord[] = [],
        overlay: Change[] = [];
      for (const [key, r] of old)
        if ((incoming.get(key)?.version ?? 0) < r.version) incoming.set(key, r);
      const latestRemote = [...incoming.values()];
      for (const change of pending) {
        const key = recordKey(change),
          server = incoming.get(key),
          before = old.get(key);
        if (equalRecord(change, server)) continue;
        overlay.push(change);
        if (
          (server?.version ?? 0) !== (before?.version ?? 0) &&
          !equalRecord(ack.get(key), server)
        ) {
          if (server) conflicts.push(server);
          if (before) incoming.set(key, before);
          else incoming.delete(key);
        }
      }
      // Keep the server snapshot separate from the local overlay for optimistic concurrency.
      this.state.records = [...incoming.values()];
      this.state.conflicts = conflicts;
      const working = new Map(
        latestRemote.map((r) => [
          recordKey(r),
          r as {
            kind: CloudRecord["kind"];
            id: string;
            value: CloudRecord["value"];
            deleted: boolean;
          },
        ]),
      );
      overlay.forEach((r) => working.set(recordKey(r), r));
      this.cache.data = materialize(working.values(), this.cache.data);
      this.everLoaded = true;
      await this.write();
      this.emit();
    });
  }
  async sync(): Promise<void> {
    if (this.stopped) return;
    if (this.busy) return this.busy;
    this.busy = this.run();
    try {
      await this.busy;
    } finally {
      this.busy = null;
    }
  }
  private async run() {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      this.status("offline");
      if (!this.everLoaded)
        this.events.error("Connect to the internet once to load this account.");
      return;
    }
    try {
      this.status("syncing");
      const response = await this.request("/api/workspace", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (response.status === 401) {
        this.status("reauth");
        if (!this.everLoaded)
          this.events.error("Sign in again to load your account.");
        return;
      }
      if (!response.ok)
        throw Error(
          "Could not load your cloud workspace. Check the connection and Supabase setup.",
        );
      const snapshot = snapshotSchema.parse(await response.json());
      if (snapshot.userId !== this.account.id) {
        this.status("reauth");
        if (!this.everLoaded)
          this.events.error("Sign in again to load your account.");
        return;
      }
      await this.ingest(snapshot.records);
      if (this.hasConflicts) {
        this.status("conflict");
        return;
      }
      for (let batch = 0; batch < 20; batch++) {
        await this.serial;
        const changes = pendingChanges(
          this.cache.data,
          this.state.records,
        ).slice(0, 100);
        if (!changes.length) {
          this.status("synced");
          this.schedule(30000);
          return;
        }
        const result = await this.request("/api/workspace", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ changes }),
        });
        if (result.status === 401) {
          this.status("reauth");
          return;
        }
        if (result.status === 409) {
          const refreshed = await this.request("/api/workspace", {
            cache: "no-store",
            credentials: "same-origin",
          });
          if (refreshed.status === 401) {
            this.status("reauth");
            return;
          }
          if (!refreshed.ok)
            throw Error("Could not load the conflicting changes. Retry sync.");
          const latest = snapshotSchema.parse(await refreshed.json());
          if (latest.userId !== this.account.id) {
            this.status("reauth");
            return;
          }
          await this.ingest(latest.records);
          this.status(this.hasConflicts ? "conflict" : "syncing");
          if (!this.hasConflicts) this.schedule();
          return;
        }
        if (!result.ok)
          throw Error(
            "Your changes are saved on this device, but could not be uploaded. Check the connection and Supabase setup.",
          );
        const body = await result.json();
        if (body.userId !== this.account.id) {
          this.status("reauth");
          return;
        }
        const committed = recordSchema.array().parse(body.records);
        const merged = new Map(
          this.state.records.map((r) => [recordKey(r), r]),
        );
        committed.forEach((r) => merged.set(recordKey(r), r));
        await this.ingest([...merged.values()], changes);
        if (this.hasConflicts) {
          this.status("conflict");
          return;
        }
      }
      this.schedule(1000);
    } catch (error) {
      this.status(
        typeof navigator !== "undefined" && navigator.onLine === false
          ? "offline"
          : "error",
      );
      this.events.error(
        error instanceof Error
          ? error.message
          : "Sync failed. Your local changes are still saved.",
      );
      this.schedule(30000);
    }
  }
}
