import type { Data } from "../model";
export type Account = { id: string; email: string; name: string };
export const recordKinds = [
  "task",
  "goal",
  "habit",
  "habit-entry",
  "reflection",
  "setting",
] as const;
export type RecordKind = (typeof recordKinds)[number];
export type RecordValue = Record<string, unknown>;
export type CloudRecord = {
  kind: RecordKind;
  id: string;
  value: RecordValue | null;
  deleted: boolean;
  version: number;
  updated_at: string;
};
export type Change = {
  kind: RecordKind;
  id: string;
  value: RecordValue | null;
  deleted: boolean;
  expectedVersion: number;
};
export type SyncState = {
  records: CloudRecord[];
  conflicts: CloudRecord[];
  importedLocal: boolean;
};
export type CachedWorkspace = { id: string; data: Data; sync?: SyncState };
export type SyncStatus =
  | "loading"
  | "syncing"
  | "synced"
  | "offline"
  | "error"
  | "conflict"
  | "reauth";
