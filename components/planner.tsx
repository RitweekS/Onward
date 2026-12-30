"use client";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowUpRight,
  ArrowRight,
  ArrowLeft,
  Plus,
  Sun,
  CalendarDays,
  Flag,
  Target,
  ChartNoAxesCombined,
  Settings,
  Bell,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Check,
  X,
  Leaf,
  BookOpen,
  Footprints,
  Sparkles,
  Clock3,
  MoreHorizontal,
  Download,
  Upload,
  Share2,
  Smartphone,
  ShieldCheck,
  CheckCheck,
  CircleHelp,
  Pencil,
  Trash2,
  Moon,
  CalendarCheck,
  Coffee,
  Link2,
} from "lucide-react";
import {
  db,
  emptyData,
  removeSampleData,
  localDate,
  shiftDate,
  weekStart,
  formatDate,
  minutes,
  duration,
  uid,
  validateData,
  type Data,
  type Task,
  type Goal,
  type Habit,
  type Category,
} from "@/lib/model";
import { calendarFile } from "@/lib/calendar";
import { CloudWorkspace } from "@/lib/sync/workspace";
import type { Account, CloudRecord, SyncStatus } from "@/lib/sync/types";
import NinetyDayPlan from "./ninety-day-plan";
import { seedCareerPlan, supports } from "@/lib/career-plan";
type Tab =
  "Today" | "Calendar" | "Goals" | "Resolutions" | "90-day plan" | "Review";
type Editor =
  | { kind: "task"; item?: Task; parent?: string; date?: string }
  | {
      kind: "goal";
      item?: Goal;
      goalKind: "weekly" | "resolution";
      parent?: string;
    }
  | { kind: "habit"; item?: Habit };
const tabs = [
  { name: "Today", icon: Sun },
  { name: "Calendar", icon: CalendarDays },
  { name: "Goals", icon: Target },
  { name: "Resolutions", icon: Flag },
  { name: "90-day plan", icon: CalendarCheck },
  { name: "Review", icon: ChartNoAxesCombined },
] as const;
const quotes = [
  "Small steps, taken consistently, can take you somewhere extraordinary.",
  "You do not need a perfect day to take one meaningful step.",
  "Make a little room today for the person you want to become.",
  "Progress is also knowing when to rest and begin again.",
];
function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? "wide" : ""}`}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-label={title}
    >
      <div className="modal-head">
        <h2>{title}</h2>
        <button
          className="icon-button"
          onClick={onClose}
          aria-label="Close dialog"
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export default function Planner({
  account = null,
  offlineOnly = false,
}: {
  account?: Account | null;
  offlineOnly?: boolean;
}) {
  const [data, setData] = useState<Data | null>(null),
    [tab, setTab] = useState<Tab>("Today"),
    [date, setDate] = useState(localDate()),
    [editor, setEditor] = useState<Editor | null>(null),
    [settings, setSettings] = useState(false),
    [tour, setTour] = useState<number | null>(null),
    [toast, setToast] = useState(""),
    [error, setError] = useState(""),
    [storageFailed, setStorageFailed] = useState(false),
    [filter, setFilter] = useState("All tasks"),
    [calendarView, setCalendarView] = useState("Week"),
    [share, setShare] = useState(false),
    [shareDetails, setShareDetails] = useState(false),
    [shareFormat, setShareFormat] = useState("Story"),
    [sharing, setSharing] = useState(false),
    [year, setYear] = useState(new Date().getFullYear()),
    [install, setInstall] = useState<Event | null>(null),
    [online, setOnline] = useState(true),
    [undo, setUndo] = useState<Data | null>(null);
  const reportRef = useRef<HTMLDivElement>(null),
    importRef = useRef<HTMLInputElement>(null),
    stateRef = useRef<Data | null>(null),
    writeQueue = useRef(Promise.resolve()),
    reminded = useRef(new Set<string>());
  const [saveState, setSaveState] = useState("saved");
  const cloud = useRef<CloudWorkspace | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("loading");
  const [syncCount, setSyncCount] = useState(0);
  const [syncConflicts, setSyncConflicts] = useState<CloudRecord[]>([]);
  const [localPlans, setLocalPlans] = useState<Data | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [accountBusy, setAccountBusy] = useState(false);
  const firstCloudLoad = useRef(true);
  useEffect(() => {
    if (!account) return;
    const controller = new CloudWorkspace(account, {
      data: (initial) => {
        const cleaned = removeSampleData(initial);
        setData(cleaned);
        stateRef.current = cleaned;
        if (cleaned !== initial) void controller.save(cleaned);
        if (firstCloudLoad.current) {
          firstCloudLoad.current = false;
          if (!initial.settings.onboarded) setTour(0);
        }
      },
      status: (status, pending) => {
        setSyncStatus(status);
        setSyncCount(pending);
      },
      conflicts: setSyncConflicts,
      error: setError,
    });
    cloud.current = controller;
    localStorage.setItem("onward:offline-account", JSON.stringify(account));
    localStorage.setItem("onward:workspace-mode", "account");
    void controller
      .start()
      .then(async () => {
        const local = await db.state.get("main");
        if (
          local &&
          !local.data.demo &&
          !controller.importedLocal &&
          (local.data.tasks.length ||
            local.data.goals.length ||
            local.data.habits.length ||
            Object.keys(local.data.reflections).length)
        )
          setLocalPlans(local.data);
      })
      .catch(() =>
        setError(
          "Could not open this account’s local cache. Check available browser storage.",
        ),
      );
    const refresh = () => {
      if (offlineOnly) {
        if (navigator.onLine) window.location.replace("/");
      } else if (document.visibilityState === "visible") void controller.sync();
    };
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel("onward-auth")
        : null;
    if (channel)
      channel.onmessage = (event) => {
        if (event.data === "signed-out") window.location.replace("/login");
      };
    return () => {
      controller.stop();
      cloud.current = null;
      channel?.close();
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [account?.id]);
  const pendingWrites = useRef(0);
  useEffect(() => {
    const beforeLeave = (event: BeforeUnloadEvent) => {
      if (pendingWrites.current > 0) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", beforeLeave);
    return () => window.removeEventListener("beforeunload", beforeLeave);
  }, []);
  const today = localDate(),
    week = weekStart(date),
    weekEnd = shiftDate(week, 6);
  function notify(s: string) {
    setToast(s);
  }
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!account) localStorage.setItem("onward:workspace-mode", "local");
    if (!account)
      db.state
        .get("main")
        .then(async (row) => {
          const stored = row?.data ?? emptyData();
          const initial = seedCareerPlan(removeSampleData(stored));
          if (initial !== stored)
            await db.state.put({ id: "main", data: initial });
          setData(initial);
          stateRef.current = initial;
          if (!initial.settings.onboarded) setTour(0);
        })
        .catch(() => {
          setStorageFailed(true);
          setError(
            "Local storage could not open. Changes cannot be saved. Try a normal browser window with storage enabled.",
          );
          setData(emptyData());
        });
    setOnline(navigator.onLine);
    const connection = () => setOnline(navigator.onLine),
      prompt = (e: Event) => {
        e.preventDefault();
        setInstall(e);
      };
    window.addEventListener("online", connection);
    window.addEventListener("offline", connection);
    window.addEventListener("beforeinstallprompt", prompt);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      navigator.serviceWorker
        .register("/sw.js")
        .catch(() =>
          setError("Offline setup failed. You can still use the app online."),
        );
    return () => {
      window.removeEventListener("online", connection);
      window.removeEventListener("offline", connection);
      window.removeEventListener("beforeinstallprompt", prompt);
    };
  }, []);
  useEffect(() => {
    if (data) document.documentElement.dataset.theme = data.settings.theme;
  }, [data?.settings.theme]);
  useEffect(() => {
    if (
      !account ||
      syncStatus !== "synced" ||
      !data ||
      data.settings.careerPlanSeeded
    )
      return;
    persist(seedCareerPlan(stateRef.current ?? data));
  }, [account?.id, syncStatus, data]);
  function persist(next: Data) {
    if (storageFailed) {
      setError(
        "Changes cannot be saved until browser storage is available. Export a backup before leaving.",
      );
      return;
    }
    stateRef.current = next;
    setData(next);
    pendingWrites.current += 1;
    setSaveState("saving");
    const save = account && cloud.current ? cloud.current.save(next) : null;
    writeQueue.current = (
      save ??
      writeQueue.current.then(async () => {
        await db.state.put({ id: "main", data: next });
      })
    )
      .then(() => {
        pendingWrites.current -= 1;
        if (pendingWrites.current === 0) setSaveState("saved");
      })
      .catch(() => {
        pendingWrites.current = Math.max(0, pendingWrites.current - 1);
        setSaveState("failed");
        setError(
          "Your last change could not be saved. Export a backup now and check available device storage.",
        );
      });
  }
  async function importDevicePlans() {
    if (!cloud.current || !localPlans || accountBusy) return;
    setAccountBusy(true);
    try {
      let source = localStorage.getItem("onward:local-source");
      if (!source) {
        source = uid();
        localStorage.setItem("onward:local-source", source);
      }
      await cloud.current.importLocal(localPlans, source);
      setImportOpen(false);
      setLocalPlans(null);
      notify("Local plans imported. Your original device copy is preserved.");
    } catch {
      setError(
        "Could not import local plans. Your original data is unchanged.",
      );
    } finally {
      setAccountBusy(false);
    }
  }
  async function signOut() {
    if (!account || accountBusy) return;
    setAccountBusy(true);
    try {
      await writeQueue.current;
      await cloud.current?.sync();
      if (cloud.current?.hasPending || cloud.current?.hasConflicts) {
        setError(
          "Sync or resolve pending changes before signing out. You can also export a backup.",
        );
        return;
      }
      const response = await fetch("/auth/sign-out", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error("Sign-out failed.");
      cloud.current?.stop();
      await db.state.delete(`account:${account.id}`);
      localStorage.removeItem("onward:offline-account");
      localStorage.removeItem("onward:workspace-mode");
      const channel =
        typeof BroadcastChannel !== "undefined"
          ? new BroadcastChannel("onward-auth")
          : null;
      channel?.postMessage("signed-out");
      channel?.close();
      window.location.replace("/login");
    } catch {
      setError("Could not sign out. Connect to the internet and try again.");
    } finally {
      setAccountBusy(false);
    }
  }
  function change(fn: (d: Data) => void) {
    if (!stateRef.current) return;
    const next = structuredClone(stateRef.current);
    fn(next);
    persist(next);
  }
  function remove(kind: "tasks" | "goals" | "habits", id: string) {
    if (!data) return;
    setUndo(structuredClone(data));
    change((d) => {
      if (kind === "tasks") d.tasks = d.tasks.filter((t) => t.id !== id);
      if (kind === "habits") d.habits = d.habits.filter((t) => t.id !== id);
      if (kind === "goals") {
        d.goals = d.goals.filter((g) => g.id !== id);
        d.tasks.forEach((t) => {
          if (t.parent === id) t.parent = "";
        });
        d.goals.forEach((g) => {
          if (g.parent === id) g.parent = "";
        });
      }
    });
    setEditor(null);
    notify("Removed. You can undo this change.");
  }
  function finishTour() {
    const next = structuredClone(stateRef.current ?? emptyData());
    next.settings.onboarded = true;
    persist(next);
    setTour(null);
    navigator.storage?.persist?.().catch(() => {});
  }
  useEffect(() => {
    if (!data?.settings.reminders) return;
    function check() {
      const now = new Date(),
        time = now.toTimeString().slice(0, 5),
        d = stateRef.current;
      if (!d || document.visibilityState !== "visible") return;
      const task = d.tasks.find(
        (t) =>
          t.date === localDate() &&
          !t.done &&
          t.start &&
          t.start <= time &&
          minutes(t.start, time) <= 10 &&
          !reminded.current.has(t.id),
      );
      if (task) {
        reminded.current.add(task.id);
        notify(`Time for: ${task.title}`);
      }
    }
    const interval = setInterval(check, 30000);
    check();
    return () => clearInterval(interval);
  }, [data?.settings.reminders]);
  if (!data)
    return (
      <div className="loading">
        <div className="brand-mark">↗</div>
        <h2>
          {error ? "Your plans could not load." : "Making room for progress."}
        </h2>
        <p role={error ? "alert" : undefined}>
          {error || "Opening your personal workspace…"}
        </p>
        {error && (
          <button className="primary" onClick={() => window.location.reload()}>
            Try again
          </button>
        )}
      </div>
    );
  const dayTasks = data.tasks.filter((t) => t.date === date),
    completed = dayTasks.filter((t) => t.done),
    weekTasks = data.tasks.filter(
      (t) =>
        t.completedAt &&
        localDate(new Date(t.completedAt)) >= week &&
        localDate(new Date(t.completedAt)) <= weekEnd &&
        t.done,
    ),
    weeklyGoals = data.goals.filter(
      (g) => g.kind === "weekly" && weekStart(g.date) === week,
    ),
    resolutions = data.goals.filter(
      (g) => g.kind === "resolution" && g.date.startsWith(String(year)),
    ),
    scheduled = data.tasks.filter((t) => t.date >= week && t.date <= weekEnd),
    recordedMinutes = scheduled.reduce(
      (a, t) => a + minutes(t.actualStart, t.actualEnd),
      0,
    ),
    plannedMinutes = scheduled.reduce((a, t) => a + minutes(t.start, t.end), 0),
    learning = data.tasks.filter(
      (t) =>
        t.note &&
        t.completedAt &&
        localDate(new Date(t.completedAt)) >= week &&
        localDate(new Date(t.completedAt)) <= weekEnd,
    ),
    revisions = data.tasks.filter(
      (t) => t.revise && !t.reviewed && t.revisionDate <= weekEnd,
    ),
    activeResolutions = data.goals.filter(
      (g) => g.kind === "resolution" && g.status === "Active",
    );
  const parents = (id: string) => {
    const parent = data.goals.find((g) => g.id === id);
    return parent ? parent.title : "";
  };
  function complete(t: Task) {
    change((d) => {
      const item = d.tasks.find((x) => x.id === t.id)!;
      item.done = !item.done;
      item.completedAt = item.done ? new Date().toISOString() : undefined;
    });
    if (!t.done) notify("One small step forward. Nicely done.");
  }
  function exportBackup() {
    const next = structuredClone(data!);
    next.settings.lastBackup = new Date().toISOString();
    const blob = new Blob([JSON.stringify(next, null, 2)], {
      type: "application/json",
    });
    download(blob, `onward-backup-${today}.json`);
    persist(next);
    notify("Backup downloaded. Keep it somewhere safe.");
  }
  function download(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
  async function restore(file: File) {
    try {
      if (file.size > 20 * 1024 * 1024)
        throw Error("Backup must be smaller than 20 MB.");
      const parsed: unknown = JSON.parse(await file.text());
      if (!validateData(parsed))
        throw Error(
          "This is not a valid Onward backup. Your existing data is unchanged.",
        );
      if (
        !window.confirm(
          "Replace this workspace with the backup? Export your current data first if you need to keep it.",
        )
      )
        return;
      setUndo(structuredClone(data!));
      persist(parsed);
      notify("Backup restored.");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not restore this backup.",
      );
    }
  }
  async function shareImage(native: boolean) {
    if (!reportRef.current || sharing) return;
    setSharing(true);
    try {
      const { toBlob } = await import("html-to-image");
      const blob = await toBlob(reportRef.current, {
        pixelRatio: 2,
        cacheBust: true,
      });
      if (!blob) throw Error("Image could not be created.");
      const file = new File([blob], `onward-week-${week}.png`, {
        type: "image/png",
      });
      if (native && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: "My week, moving onward",
        });
      } else {
        download(blob, file.name);
        notify("Report saved as an image. Share it in your favorite app.");
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        setError("Could not share this image. Try saving it instead.");
    } finally {
      setSharing(false);
    }
  }
  const taskRow = (t: Task) => (
    <div className={`task-row ${t.done ? "done" : ""}`} key={t.id}>
      <button
        aria-label={`${t.done ? "Reopen" : "Complete"} ${t.title}`}
        className={`check-button ${t.done ? "checked" : ""}`}
        onClick={() => complete(t)}
      >
        {t.done && <Check size={14} />}
      </button>
      <button
        className="task-text"
        onClick={() => setEditor({ kind: "task", item: t })}
      >
        <span>
          {t.title}
          {t.priority && !t.done && <span className="tiny-star">✦</span>}
        </span>
        <small>
          <span className={`category-dot ${t.category.toLowerCase()}`} />
          {t.category}
          {t.start && (
            <>
              {" "}
              <span className="dot-separator">·</span> {t.start}
              {t.end ? ` – ${t.end}` : ""}
            </>
          )}
          {t.parent && (
            <span className="task-parent">
              <Link2 size={11} />
              {parents(t.parent)}
            </span>
          )}
        </small>
      </button>
      <button
        className="icon-button task-edit"
        aria-label={`Edit ${t.title}`}
        onClick={() => setEditor({ kind: "task", item: t })}
      >
        <MoreHorizontal size={19} />
      </button>
    </div>
  );
  const sectionHeading = (
    eyebrow: string,
    title: string,
    description: string,
  ) => (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <button
        className="primary"
        onClick={() =>
          setEditor(
            tab === "Goals"
              ? { kind: "goal", goalKind: "weekly" }
              : tab === "Resolutions"
                ? { kind: "goal", goalKind: "resolution" }
                : { kind: "task", date },
          )
        }
      >
        <Plus size={17} />
        {tab === "Goals"
          ? "New weekly goal"
          : tab === "Resolutions"
            ? "New resolution"
            : "Add task"}
      </button>
    </div>
  );
  const goalCard = (g: Goal, index: number) => {
    const children = data.tasks.filter((t) =>
        supports(t.parent, g.id, data.goals),
      ),
      done = children.filter((t) => t.done).length;
    return (
      <article className={`goal-card goal-color-${index % 4}`} key={g.id}>
        <div className="goal-top">
          <span className="goal-symbol">
            {
              [
                <Sparkles key="s" />,
                <Leaf key="l" />,
                <BookOpen key="b" />,
                <Flag key="f" />,
              ][index % 4]
            }
          </span>
          <button
            className="icon-button"
            onClick={() =>
              setEditor({
                kind: "goal",
                goalKind: g.kind === "resolution" ? "resolution" : "weekly",
                item: g,
              })
            }
            aria-label={`Edit ${g.title}`}
          >
            <MoreHorizontal size={20} />
          </button>
        </div>
        <span className={`status ${g.status.toLowerCase()}`}>
          {g.status === "Active" && <span />}
          {g.status}
        </span>
        <h3>{g.title}</h3>
        <p>
          {g.why || "One meaningful commitment. A little progress at a time."}
        </p>
        {g.parent && (
          <div className="support-label">
            <Flag size={12} />
            {parents(g.parent)}
          </div>
        )}
        <div className="goal-foot">
          <span>
            {children.length
              ? `${done} of ${children.length} linked tasks completed`
              : "Your next small step starts here"}
          </span>
          <button
            className="text-button"
            onClick={() => setEditor({ kind: "task", parent: g.id, date })}
          >
            Add task <ArrowRight size={14} />
          </button>
        </div>
        {g.note && <div className="goal-note">“{g.note}”</div>}
      </article>
    );
  };
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#today" onClick={() => setTab("Today")}>
          <span className="brand-mark">↗</span>onward
          <span className="brand-period">.</span>
        </a>
        <div className="workspace-label">YOUR PERSONAL SPACE</div>
        <nav aria-label="Main navigation">
          {tabs.map(({ name, icon: Icon }) => (
            <button
              key={name}
              aria-label={name}
              className={`nav-item ${tab === name ? "active" : ""}`}
              onClick={() => {
                setTab(name);
                setDate(today);
              }}
            >
              <Icon size={19} />
              <span>{name}</span>
              {name === "Resolutions" && activeResolutions.length > 0 && (
                <span className="nav-count">{activeResolutions.length}</span>
              )}
              {name === "Today" && <span className="active-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-intention">
          <div className="plant-art">
            <Leaf size={30} />
            <Sparkles size={15} />
          </div>
          <span>
            A little closer,
            <br />
            <strong>every day.</strong>
          </span>
          <p>
            Big changes start with
            <br />
            small, everyday choices.
          </p>
        </div>
        <div className="sidebar-bottom">
          <button onClick={() => setSettings(true)} className="nav-item">
            <Settings size={18} />
            Settings & backup
          </button>
          <div className="user-profile">
            <div className="avatar">
              {data.settings.name ? data.settings.name[0].toUpperCase() : "Y"}
            </div>
            <div>
              <strong>
                {data.settings.name || account?.name || "Your space"}
              </strong>
              <small>
                <span className="online-dot" />
                {account ? "Account workspace" : "Stored on this device"}
              </small>
            </div>
            <ShieldCheck size={17} />
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            My workspace <ChevronRight size={13} />
            <span>{tab}</span>
          </div>
          <a
            className="mobile-brand"
            href="#today"
            onClick={() => setTab("Today")}
          >
            ↗ onward.
          </a>
          <div className="topbar-right">
            <span
              className="local-badge"
              aria-label="Storage status"
              aria-live="polite"
              data-save-state={saveState}
              title={
                online ? "Your data stays on this device" : "Working offline"
              }
            >
              <span className="online-dot" />
              {saveState === "saving"
                ? "Saving…"
                : saveState === "failed"
                  ? "Not saved — export a backup"
                  : !account
                    ? "Saved on this device"
                    : syncStatus === "synced"
                      ? "Synced to your account"
                      : syncStatus === "offline"
                        ? "Saved locally · offline"
                        : syncStatus === "conflict"
                          ? "Review conflicting edits"
                          : syncStatus === "reauth"
                            ? "Sign in to resume sync"
                            : syncStatus === "error"
                              ? "Saved locally · sync paused"
                              : "Syncing…"}
            </span>
            <button
              className="icon-button"
              aria-label="Reminder settings"
              onClick={() => setSettings(true)}
            >
              <Bell size={19} />
            </button>
            <button
              className="avatar"
              onClick={() => setSettings(true)}
              aria-label="Open settings"
            >
              {data.settings.name ? data.settings.name[0].toUpperCase() : "Y"}
            </button>
          </div>
        </header>
        <main>
          {account && syncStatus === "reauth" && (
            <div className="account-banner">
              Your session has expired. Local changes are kept on this device.
              <a href="/login" className="text-button">
                Sign in again <ArrowRight size={14} />
              </a>
            </div>
          )}
          {account && localPlans && (
            <div className="account-banner">
              <span>
                Your existing local plans are ready to import into this account.
              </span>
              <button
                className="text-button"
                onClick={() => setImportOpen(true)}
              >
                Review import <ArrowRight size={14} />
              </button>
            </div>
          )}
          {account && syncConflicts.length > 0 && (
            <section className="sync-conflict">
              <h2>These records changed on another device.</h2>
              <p>
                Your local edits are saved. Choose which version to keep for the{" "}
                {syncConflicts.length} conflicting{" "}
                {syncConflicts.length === 1 ? "record" : "records"}.
              </p>
              <ul>
                {syncConflicts.slice(0, 6).map((r) => (
                  <li key={r.kind + ":" + r.id}>
                    {String(
                      r.value?.title ||
                        (r.kind === "reflection"
                          ? "Weekly reflection"
                          : r.kind === "setting"
                            ? "Account preference"
                            : "Activity record"),
                    )}
                    {r.deleted ? " (deleted on another device)" : ""}
                  </li>
                ))}
              </ul>
              <div className="inline-actions">
                <button
                  className="secondary small"
                  onClick={() => void cloud.current?.resolve("local")}
                >
                  Keep this device’s edits
                </button>
                <button
                  className="secondary small"
                  onClick={() => void cloud.current?.resolve("cloud")}
                >
                  Use the cloud version
                </button>
              </div>
            </section>
          )}
          {error && (
            <div role="alert" className="error-banner">
              {error}
              <button onClick={() => setError("")} aria-label="Dismiss error">
                <X size={16} />
              </button>
            </div>
          )}
          {tab === "90-day plan" && (
            <NinetyDayPlan
              data={data}
              onSave={(goal) =>
                change((d) => {
                  const index = d.goals.findIndex((g) => g.id === goal.id);
                  if (index < 0) d.goals.push(goal);
                  else d.goals[index] = goal;
                })
              }
              onTask={(id) => setEditor({ kind: "task", parent: id, date })}
              onWeekly={(id) =>
                setEditor({ kind: "goal", goalKind: "weekly", parent: id })
              }
            />
          )}
          {tab === "Today" && (
            <>
              {sectionHeading(
                formatDate(date, {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                }),
                date === today
                  ? `A fresh day, ${data.settings.name || "a fresh start"}.`
                  : "A little progress, every day.",
                "Make time for what matters. The small steps count.",
              )}
              <section className="hero">
                <div className="hero-copy">
                  <span className="hero-label">
                    <Sparkles size={14} /> YOUR NEXT CHAPTER
                  </span>
                  <h2>
                    Big intentions.
                    <br />
                    <em>Small, everyday steps.</em>
                  </h2>
                  <p>
                    Your resolutions are the direction.
                    <br className="desktop-break" /> Today is where you take the
                    next step.
                  </p>
                  <button onClick={() => setTab("Resolutions")}>
                    Explore my resolutions <ArrowUpRight size={16} />
                  </button>
                </div>
                <div className="hero-art" aria-hidden="true">
                  <div className="art-orbit orbit-one" />
                  <div className="art-orbit orbit-two" />
                  <span className="art-star star-one">✧</span>
                  <span className="art-star star-two">✦</span>
                  <div className="art-stem" />
                  <div className="art-leaf leaf-one" />
                  <div className="art-leaf leaf-two" />
                  <div className="art-leaf leaf-three" />
                  <div className="art-leaf leaf-four" />
                  <div className="art-hill hill-one" />
                  <div className="art-hill hill-two" />
                  <div className="art-steps">
                    <i />
                    <i />
                    <i />
                    <i />
                  </div>
                  <div className="art-sun" />
                </div>
                <div className="hero-tag">
                  <span className="online-dot" />A year of becoming
                </div>
              </section>
              <div className="stats-grid">
                <div className="stat-card">
                  <span className="stat-icon green">
                    <CheckCheck size={20} />
                  </span>
                  <div>
                    <span className="stat-title">Today’s progress</span>
                    <strong>
                      {completed.length}
                      <small> / {dayTasks.length} tasks</small>
                    </strong>
                  </div>
                  <div
                    className="mini-progress"
                    style={{
                      background: `conic-gradient(var(--green) ${dayTasks.length ? (completed.length / dayTasks.length) * 100 : 0}%,var(--border) 0)`,
                    }}
                  >
                    <span />
                  </div>
                </div>
                <div className="stat-card">
                  <span className="stat-icon amber">
                    <Target size={20} />
                  </span>
                  <div>
                    <span className="stat-title">Weekly goals</span>
                    <strong>
                      {
                        weeklyGoals.filter((g) => g.status === "Achieved")
                          .length
                      }
                      <small> / {weeklyGoals.length} achieved</small>
                    </strong>
                  </div>
                </div>
                <div className="stat-card">
                  <span className="stat-icon purple">
                    <Clock3 size={20} />
                  </span>
                  <div>
                    <span className="stat-title">Time planned today</span>
                    <strong>
                      {duration(
                        dayTasks.reduce(
                          (n, t) => n + minutes(t.start, t.end),
                          0,
                        ),
                      )}
                      <small> with intention</small>
                    </strong>
                  </div>
                </div>
              </div>
              <div className="dashboard-grid">
                <div className="main-column">
                  <section className="panel task-panel">
                    <div className="panel-heading">
                      <h2>
                        Your day, one step at a time{" "}
                        <span className="count">{dayTasks.length}</span>
                      </h2>
                      <button
                        className="text-button"
                        onClick={() => setTab("Calendar")}
                      >
                        View calendar <ArrowUpRight size={14} />
                      </button>
                    </div>
                    <div className="task-toolbar">
                      <div className="segmented">
                        {["All tasks", "To do", "Completed"].map((f) => (
                          <button
                            key={f}
                            className={filter === f ? "selected" : ""}
                            onClick={() => setFilter(f)}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                      <button
                        className="date-button"
                        onClick={() =>
                          setDate(date === today ? shiftDate(today, 1) : today)
                        }
                      >
                        <CalendarDays size={14} />
                        {date === today ? "Today" : formatDate(date)}
                        <ChevronDown size={12} />
                      </button>
                    </div>
                    {dayTasks
                      .filter(
                        (t) =>
                          filter === "All tasks" ||
                          (filter === "Completed" ? t.done : !t.done),
                      )
                      .map(taskRow)}
                    {dayTasks.filter(
                      (t) =>
                        filter === "All tasks" ||
                        (filter === "Completed" ? t.done : !t.done),
                    ).length === 0 && (
                      <div className="empty-state">
                        <Sun size={29} />
                        <h3>
                          {filter === "Completed"
                            ? "Your next small win is ahead."
                            : "A little space for what matters."}
                        </h3>
                        <p>
                          {filter === "Completed"
                            ? "Completed tasks will appear here."
                            : "Add one thing you want to make time for."}
                        </p>
                      </div>
                    )}
                    <button
                      className="add-task-line"
                      onClick={() => setEditor({ kind: "task", date })}
                    >
                      <Plus size={17} />
                      Add a task <span>Keep it small. Make it happen.</span>
                    </button>
                  </section>
                  <section className="panel habits-panel">
                    <div className="panel-heading">
                      <div>
                        <h2>Little habits, lasting change</h2>
                        <p>Consistency over perfection.</p>
                      </div>
                      <button
                        className="icon-button"
                        onClick={() => setEditor({ kind: "habit" })}
                        aria-label="Add habit"
                      >
                        <Plus size={18} />
                      </button>
                    </div>
                    <div className="habit-grid">
                      {data.habits
                        .filter((h) =>
                          h.days.includes(new Date(date + "T12:00").getDay()),
                        )
                        .map((h, i) => (
                          <div
                            key={h.id}
                            className={`habit ${h.entries.includes(date) ? "habit-done" : ""}`}
                          >
                            <button
                              className="habit-main"
                              onClick={() =>
                                change((d) => {
                                  const item = d.habits.find(
                                    (x) => x.id === h.id,
                                  )!;
                                  item.entries = item.entries.includes(date)
                                    ? item.entries.filter((x) => x !== date)
                                    : [...item.entries, date];
                                })
                              }
                            >
                              <span className={`habit-icon habit-${i % 3}`}>
                                {i % 3 === 0 ? (
                                  <BookOpen size={20} />
                                ) : i % 3 === 1 ? (
                                  <Footprints size={20} />
                                ) : (
                                  <Sparkles size={20} />
                                )}
                              </span>
                              <strong>{h.title}</strong>
                              <span className="habit-check">
                                {h.entries.includes(date) ? (
                                  <Check size={13} />
                                ) : (
                                  <Plus size={13} />
                                )}
                              </span>
                            </button>
                            <button
                              className="habit-settings"
                              aria-label={`Edit habit ${h.title}`}
                              onClick={() =>
                                setEditor({ kind: "habit", item: h })
                              }
                            >
                              <MoreHorizontal size={14} />
                            </button>
                          </div>
                        ))}
                      {!data.habits.length && (
                        <button
                          className="empty-add"
                          onClick={() => setEditor({ kind: "habit" })}
                        >
                          <Plus size={18} />
                          Start a simple habit
                        </button>
                      )}
                    </div>
                  </section>
                  <div className="quote">
                    <span>“</span>
                    <div>
                      <p>
                        {
                          quotes[
                            new Date(date + "T12:00").getDate() % quotes.length
                          ]
                        }
                      </p>
                      <small>A LITTLE REMINDER FOR TODAY</small>
                    </div>
                    <Leaf size={25} />
                  </div>
                </div>
                <aside className="right-column">
                  <section className="panel weekly-panel">
                    <div className="panel-heading">
                      <h2>
                        <Target size={17} />
                        This week’s focus
                      </h2>
                      <button
                        className="icon-button"
                        onClick={() => setTab("Goals")}
                        aria-label="View weekly goals"
                      >
                        <ArrowUpRight size={17} />
                      </button>
                    </div>
                    <span className="subtle-label">
                      {formatDate(week)} – {formatDate(weekEnd)}
                    </span>
                    {weeklyGoals.slice(0, 3).map((g) => {
                      const tasks = data.tasks.filter((t) => t.parent === g.id),
                        done = tasks.filter((t) => t.done).length;
                      return (
                        <button
                          className="weekly-item"
                          key={g.id}
                          onClick={() =>
                            setEditor({
                              kind: "goal",
                              goalKind: "weekly",
                              item: g,
                            })
                          }
                        >
                          <strong>{g.title}</strong>
                          {g.parent && (
                            <small>
                              <Flag size={11} />
                              {parents(g.parent)}
                            </small>
                          )}
                          <div className="progress-track">
                            <i
                              style={{
                                width: `${g.status === "Achieved" ? 100 : tasks.length ? (done / tasks.length) * 100 : 0}%`,
                              }}
                            />
                          </div>
                          <span>
                            {g.status === "Achieved"
                              ? "Achieved"
                              : `${done} / ${tasks.length} linked tasks`}
                          </span>
                        </button>
                      );
                    })}
                    {!weeklyGoals.length && (
                      <p className="empty-copy">
                        What would make this a meaningful week?
                      </p>
                    )}
                    <button
                      className="text-button full-width"
                      onClick={() =>
                        setEditor({ kind: "goal", goalKind: "weekly" })
                      }
                    >
                      <Plus size={14} />
                      Add a weekly goal
                    </button>
                  </section>
                  <section className="revision-card">
                    <span className="revision-icon">
                      <BookOpen size={21} />
                    </span>
                    <h3>A little refresh?</h3>
                    <p>
                      {revisions.length
                        ? `${revisions.length} learning ${revisions.length === 1 ? "note is" : "notes are"} ready to revisit. Give what you learned a little room to stick.`
                        : "Save what you learn. Come back to it when you’re ready."}
                    </p>
                    <button onClick={() => setTab("Review")}>
                      Visit your learning notes <ArrowRight size={14} />
                    </button>
                  </section>
                  <div className="privacy-note">
                    <ShieldCheck size={15} />
                    <span>
                      Your plans stay yours.
                      <br />
                      {account
                        ? "Saved to your account, with a local cache."
                        : "Saved locally, on this device."}
                    </span>
                  </div>
                </aside>
              </div>
            </>
          )}
          {tab === "Resolutions" && (
            <>
              {sectionHeading(
                "THE BIGGER PICTURE",
                "Your year. Your direction.",
                "Intentions to return to, not rules to live by.",
              )}
              <div className="resolution-banner">
                <div>
                  <span className="eyebrow">A YEAR OF BECOMING</span>
                  <h2>
                    Make room for the life
                    <br />
                    you want to build.
                  </h2>
                  <p>
                    Some days you leap. Some days you take a small step. Both
                    count.
                  </p>
                </div>
                <div className="year-display">
                  {year}
                  <span>ONE DAY AT A TIME</span>
                </div>
              </div>
              <div className="section-toolbar">
                <h2>
                  Your resolutions{" "}
                  <span className="count">{resolutions.length}</span>
                </h2>
                <div className="year-picker">
                  <button
                    className="icon-button"
                    aria-label="Previous year"
                    onClick={() => setYear(year - 1)}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  {year}
                  <button
                    className="icon-button"
                    aria-label="Next year"
                    onClick={() => setYear(year + 1)}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
              <div className="goals-grid">
                {resolutions.map(goalCard)}
                <button
                  className="new-goal-card"
                  onClick={() =>
                    setEditor({ kind: "goal", goalKind: "resolution" })
                  }
                >
                  <span>
                    <Plus size={23} />
                  </span>
                  <h3>A new intention</h3>
                  <p>What matters to you this year?</p>
                </button>
              </div>
              <div className="gentle-note">
                <Leaf size={19} />
                <p>
                  Your direction can evolve. Update your intentions as you grow.
                </p>
              </div>
            </>
          )}
          {tab === "Goals" && (
            <>
              {sectionHeading(
                "ONE WEEK AT A TIME",
                "A little focus goes a long way.",
                "Choose a few outcomes that would make this week meaningful.",
              )}
              <div className="section-toolbar">
                <DateNav
                  date={week}
                  onChange={setDate}
                  step={7}
                  label={`${formatDate(week)} – ${formatDate(weekEnd)}`}
                />
                <span className="subtle-label">
                  {weeklyGoals.filter((g) => g.status === "Achieved").length} of{" "}
                  {weeklyGoals.length} achieved
                </span>
              </div>
              <div className="goals-grid">
                {weeklyGoals.map(goalCard)}
                <button
                  className="new-goal-card"
                  onClick={() =>
                    setEditor({ kind: "goal", goalKind: "weekly" })
                  }
                >
                  <span>
                    <Plus size={23} />
                  </span>
                  <h3>One meaningful outcome</h3>
                  <p>Keep it realistic. Leave room for life.</p>
                </button>
              </div>
              <div className="gentle-note">
                <Link2 size={18} />
                <p>
                  Connect a goal to a resolution if it fits. Independent goals
                  are welcome here, too.
                </p>
              </div>
            </>
          )}
          {tab === "Calendar" && (
            <>
              {sectionHeading(
                "MAKE ROOM FOR WHAT MATTERS",
                "Your time, with intention.",
                "Plan your day. Record what happened. Find a rhythm that works.",
              )}
              <section className="panel calendar-panel">
                <div className="calendar-toolbar">
                  <DateNav
                    date={date}
                    onChange={(next) => {
                      if (calendarView !== "Month") {
                        setDate(next);
                        return;
                      }
                      const d = new Date(date + "T12:00:00");
                      d.setDate(1);
                      d.setMonth(d.getMonth() + (next > date ? 1 : -1));
                      setDate(localDate(d));
                    }}
                    step={
                      calendarView === "Week"
                        ? 7
                        : calendarView === "Month"
                          ? 28
                          : 1
                    }
                    label={
                      calendarView === "Week"
                        ? `${formatDate(week)} – ${formatDate(weekEnd)}`
                        : formatDate(
                            date,
                            calendarView === "Month"
                              ? { month: "long", year: "numeric" }
                              : {
                                  weekday: "long",
                                  month: "short",
                                  day: "numeric",
                                },
                          )
                    }
                  />
                  <div className="segmented">
                    {["Month", "Week", "Day"].map((v) => (
                      <button
                        className={calendarView === v ? "selected" : ""}
                        key={v}
                        onClick={() => setCalendarView(v)}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                  <button
                    className="secondary small"
                    onClick={() => setDate(today)}
                  >
                    Today
                  </button>
                </div>
                {calendarView === "Month" ? (
                  <div className="month-grid">
                    {["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map(
                      (d) => (
                        <div className="month-label" key={d}>
                          {d}
                        </div>
                      ),
                    )}
                    {Array.from({ length: 42 }, (_, i) => {
                      const first = weekStart(date.slice(0, 7) + "-01"),
                        day = shiftDate(first, i),
                        tasks = data.tasks.filter((t) => t.date === day);
                      return (
                        <button
                          key={day}
                          className={`month-day ${day === today ? "is-today" : ""} ${day.slice(0, 7) !== date.slice(0, 7) ? "muted-day" : ""}`}
                          onClick={() => {
                            setDate(day);
                            setCalendarView("Day");
                          }}
                        >
                          <span>{Number(day.slice(-2))}</span>
                          {tasks.slice(0, 2).map((t) => (
                            <small
                              key={t.id}
                              className={t.done ? "completed-event" : ""}
                            >
                              {t.start} {t.title}
                            </small>
                          ))}
                          {tasks.length > 2 && (
                            <em>+{tasks.length - 2} more</em>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div
                    className={`week-grid ${calendarView === "Day" ? "day-view" : ""}`}
                  >
                    {Array.from(
                      { length: calendarView === "Day" ? 1 : 7 },
                      (_, i) => {
                        const day =
                          calendarView === "Day" ? date : shiftDate(week, i);
                        return (
                          <div
                            className={`calendar-day ${day === today ? "is-today" : ""}`}
                            key={day}
                          >
                            <button
                              className="day-heading"
                              onClick={() => {
                                setDate(day);
                                setCalendarView("Day");
                              }}
                            >
                              <small>
                                {formatDate(day, { weekday: "short" })}
                              </small>
                              <strong>{Number(day.slice(-2))}</strong>
                            </button>
                            <div className="day-events">
                              {data.tasks
                                .filter((t) => t.date === day)
                                .sort((a, b) =>
                                  (a.start || "99").localeCompare(
                                    b.start || "99",
                                  ),
                                )
                                .map((t) => (
                                  <button
                                    key={t.id}
                                    className={`calendar-event event-${t.category.toLowerCase()} ${t.done ? "event-done" : ""}`}
                                    onClick={() =>
                                      setEditor({ kind: "task", item: t })
                                    }
                                  >
                                    <small>
                                      {t.start
                                        ? `${t.start}${t.end ? ` – ${t.end}` : ""}`
                                        : "Anytime"}
                                    </small>
                                    <strong>{t.title}</strong>
                                    {t.done && (
                                      <span>
                                        <Check size={11} />
                                        Completed
                                      </span>
                                    )}
                                    {t.actualStart && (
                                      <span>
                                        Actual: {t.actualStart}–{t.actualEnd}
                                      </span>
                                    )}
                                  </button>
                                ))}
                              <button
                                className="calendar-add"
                                onClick={() =>
                                  setEditor({ kind: "task", date: day })
                                }
                              >
                                <Plus size={14} />
                                <span>Add task</span>
                              </button>
                            </div>
                          </div>
                        );
                      },
                    )}
                  </div>
                )}
                <div className="calendar-legend">
                  {["Work", "Learning", "Personal", "Rest"].map((c) => (
                    <span key={c}>
                      <i className={`category-dot ${c.toLowerCase()}`} />
                      {c}
                    </span>
                  ))}
                  <button
                    className="text-button legend-note"
                    onClick={() => {
                      const selected = data.tasks.filter((t) =>
                        calendarView === "Month"
                          ? t.date.slice(0, 7) === date.slice(0, 7)
                          : calendarView === "Day"
                            ? t.date === date
                            : t.date >= week && t.date <= weekEnd,
                      );
                      if (!selected.some((t) => t.start && t.end)) {
                        notify(
                          "Add a planned start and end time to export reminders.",
                        );
                        return;
                      }
                      download(
                        new Blob([calendarFile(selected)], {
                          type: "text/calendar;charset=utf-8",
                        }),
                        `onward-calendar-${date}.ics`,
                      );
                      notify(
                        "Calendar saved. Import it into your calendar app; alert support depends on that app.",
                      );
                    }}
                  >
                    <Download size={12} />
                    Export reminders
                  </button>
                </div>
              </section>
              {calendarView === "Day" && (
                <section className="panel timeline-panel">
                  <div className="panel-heading">
                    <h2>
                      <Clock3 size={18} />
                      Day timeline
                    </h2>
                    <span className="subtle-label">
                      Planned alongside actual
                    </span>
                  </div>
                  {data.tasks
                    .filter(
                      (t) => t.date === date && (t.start || t.actualStart),
                    )
                    .sort((a, b) =>
                      (a.start || a.actualStart).localeCompare(
                        b.start || b.actualStart,
                      ),
                    )
                    .map((t) => (
                      <button
                        className="timeline-row"
                        key={t.id}
                        onClick={() => setEditor({ kind: "task", item: t })}
                      >
                        <time>{t.start || t.actualStart}</time>
                        <span
                          className={`timeline-marker ${t.category.toLowerCase()}`}
                        />
                        <div>
                          <strong>{t.title}</strong>
                          <small>
                            Planned:{" "}
                            {t.start && t.end
                              ? `${t.start}–${t.end}`
                              : "Not recorded"}{" "}
                            <span>·</span> Actual:{" "}
                            {t.actualStart && t.actualEnd
                              ? `${t.actualStart}–${t.actualEnd}`
                              : "Not recorded"}
                          </small>
                        </div>
                        <Pencil size={14} />
                      </button>
                    ))}
                  {!data.tasks.some(
                    (t) => t.date === date && (t.start || t.actualStart),
                  ) && (
                    <p className="empty-copy">
                      Add a time slot or record an activity to begin your
                      timeline.
                    </p>
                  )}
                </section>
              )}
              <div className="gentle-note">
                <Coffee size={18} />
                <p>
                  Unrecorded time is simply untracked. Rest belongs in your day,
                  too.
                </p>
              </div>
            </>
          )}
          {tab === "Review" && (
            <>
              {sectionHeading(
                "PAUSE. NOTICE. MOVE FORWARD.",
                "Look how far you’ve come.",
                "A little reflection helps you make your next week your own.",
              )}
              <div className="section-toolbar">
                <DateNav
                  date={week}
                  onChange={setDate}
                  step={7}
                  label={`${formatDate(week)} – ${formatDate(weekEnd)}`}
                />
                <button className="primary" onClick={() => setShare(true)}>
                  <Share2 size={16} />
                  Share your week
                </button>
              </div>
              <div className="review-stats">
                <div>
                  <CheckCheck />
                  <strong>{weekTasks.length}</strong>
                  <span>Tasks completed</span>
                </div>
                <div>
                  <Target />
                  <strong>
                    {weeklyGoals.filter((g) => g.status === "Achieved").length}
                  </strong>
                  <span>Weekly goals achieved</span>
                </div>
                <div>
                  <Clock3 />
                  <strong>{duration(recordedMinutes)}</strong>
                  <span>Actual time recorded</span>
                </div>
                <div>
                  <BookOpen />
                  <strong>{learning.length}</strong>
                  <span>Learning notes saved</span>
                </div>
              </div>
              <div className="review-grid">
                <section className="panel">
                  <div className="panel-heading">
                    <h2>This week’s small wins</h2>
                    <CheckCheck size={18} />
                  </div>
                  {weekTasks.slice(0, 10).map(taskRow)}
                  {!weekTasks.length && (
                    <p className="empty-copy">
                      Completed tasks will collect here. Small wins count.
                    </p>
                  )}
                  <div className="panel-heading inner-heading">
                    <h2>Still on your list</h2>
                  </div>
                  {scheduled
                    .filter((t) => !t.done)
                    .map((t) => (
                      <div className="pending-row" key={t.id}>
                        <button
                          onClick={() => setEditor({ kind: "task", item: t })}
                        >
                          {t.title}
                        </button>
                        <button
                          className="text-button"
                          onClick={() => {
                            change((d) => {
                              d.tasks.find((x) => x.id === t.id)!.date =
                                shiftDate(week, 7);
                            });
                            notify("Moved to next Monday.");
                          }}
                        >
                          Next week <ArrowRight size={13} />
                        </button>
                      </div>
                    ))}
                  {!scheduled.some((t) => !t.done) && (
                    <p className="empty-copy">
                      No unfinished tasks scheduled for this week.
                    </p>
                  )}
                </section>
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Your time this week</h2>
                    <Clock3 size={18} />
                  </div>
                  <div className="time-totals">
                    <div>
                      <strong>{duration(plannedMinutes)}</strong>
                      <small>Planned</small>
                    </div>
                    <div>
                      <strong>{duration(recordedMinutes)}</strong>
                      <small>Recorded</small>
                    </div>
                  </div>
                  {(["Work", "Learning", "Personal", "Rest"] as Category[]).map(
                    (c) => {
                      const n = scheduled
                        .filter((t) => t.category === c)
                        .reduce(
                          (a, t) => a + minutes(t.actualStart, t.actualEnd),
                          0,
                        );
                      return (
                        <div className="time-category" key={c}>
                          <div>
                            <span>
                              <i
                                className={`category-dot ${c.toLowerCase()}`}
                              />
                              {c}
                            </span>
                            <strong>{duration(n)}</strong>
                          </div>
                          <div className="progress-track">
                            <i
                              className={c.toLowerCase()}
                              style={{
                                width: `${recordedMinutes ? (n / recordedMinutes) * 100 : 0}%`,
                              }}
                            />
                          </div>
                        </div>
                      );
                    },
                  )}
                  <p className="caption">
                    Only manually recorded time is included. Untracked time is
                    not counted.
                  </p>
                </section>
                <section className="panel">
                  <div className="panel-heading">
                    <h2>
                      <BookOpen size={18} />
                      What you learned
                    </h2>
                  </div>
                  {learning.map((t) => (
                    <div className="learning-note" key={t.id}>
                      <strong>{t.title}</strong>
                      <p>{t.note}</p>
                      <button
                        className="text-button"
                        onClick={() => setEditor({ kind: "task", item: t })}
                      >
                        Edit note <Pencil size={12} />
                      </button>
                    </div>
                  ))}
                  {!learning.length && (
                    <p className="empty-copy">
                      Open a task and add a learning note. Your discoveries will
                      appear here.
                    </p>
                  )}
                </section>
                <section className="panel">
                  <div className="panel-heading">
                    <h2>
                      <Sparkles size={18} />A little revision
                    </h2>
                    <span className="count">{revisions.length}</span>
                  </div>
                  {revisions.map((t) => (
                    <div className="learning-note" key={t.id}>
                      <strong>{t.title}</strong>
                      <p>
                        {t.note ||
                          "Revisit this topic and try putting it into practice."}
                      </p>
                      <div className="inline-actions">
                        <button
                          className="secondary small"
                          onClick={() => {
                            change((d) => {
                              d.tasks.find((x) => x.id === t.id)!.reviewed =
                                true;
                            });
                            notify(
                              "Reviewed. A little knowledge, made stronger.",
                            );
                          }}
                        >
                          <Check size={13} />
                          Reviewed
                        </button>
                        <button
                          className="text-button"
                          onClick={() =>
                            change((d) => {
                              d.tasks.find((x) => x.id === t.id)!.revisionDate =
                                shiftDate(week, 7);
                            })
                          }
                        >
                          Next week <ArrowRight size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                  {!revisions.length && (
                    <p className="empty-copy">
                      Nothing waiting for revision. Mark a learning note “Revise
                      later” to keep it here.
                    </p>
                  )}
                </section>
              </div>
              <section className="panel reflection">
                <div>
                  <span className="eyebrow">A MOMENT FOR YOU</span>
                  <h2>What would you like to change next week?</h2>
                  <p>No perfect answers. Just something to carry forward.</p>
                </div>
                <textarea
                  aria-label="Weekly reflection"
                  placeholder="One thing I want to make more room for…"
                  value={data.reflections[week] || ""}
                  onChange={(e) =>
                    change((d) => {
                      d.reflections[week] = e.target.value;
                    })
                  }
                />
                <span className="caption">
                  Saved automatically on this device.
                </span>
              </section>
            </>
          )}
          <footer className="page-footer">
            <span>Small steps. Your own pace.</span>
            <span>
              Made for a little more intention <Leaf size={12} />
            </span>
          </footer>
        </main>
      </div>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {tabs.map(({ name, icon: Icon }) => (
          <button
            key={name}
            className={tab === name ? "active" : ""}
            onClick={() => {
              setTab(name);
              setDate(today);
            }}
          >
            <Icon size={20} />
            <span>{name}</span>
          </button>
        ))}
      </nav>
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          {toast}
          {undo && (
            <button
              onClick={() => {
                persist(undo);
                setUndo(null);
                notify("Change undone.");
              }}
            >
              Undo
            </button>
          )}
          <button
            onClick={() => setToast("")}
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      )}
      {editor && (
        <EditorModal
          editor={editor}
          data={data}
          date={date}
          year={year}
          onClose={() => setEditor(null)}
          onDelete={remove}
          onSave={(item, kind) => {
            change((d) => {
              if (kind === "task") {
                const t = item as Task;
                if (t.priority)
                  d.tasks.forEach((other) => {
                    if (other.date === t.date && other.id !== t.id)
                      other.priority = false;
                  });
                const i = d.tasks.findIndex((x) => x.id === t.id);
                if (i >= 0) d.tasks[i] = t;
                else d.tasks.push(t);
              } else if (kind === "goal") {
                const g = item as Goal;
                const i = d.goals.findIndex((x) => x.id === g.id);
                if (i >= 0) d.goals[i] = g;
                else d.goals.push(g);
              } else {
                const h = item as Habit;
                const i = d.habits.findIndex((x) => x.id === h.id);
                if (i >= 0) d.habits[i] = h;
                else d.habits.push(h);
              }
            });
            setEditor(null);
            notify("Saved. A little more intention.");
          }}
        />
      )}
      {settings && (
        <Modal title="Make this space yours" onClose={() => setSettings(false)}>
          <div className="settings-content">
            <section className="account-settings">
              <h3>{account ? "Your account" : "Account sync"}</h3>
              {account ? (
                <>
                  <p>{account.email}</p>
                  <p className="caption">
                    {syncStatus === "synced"
                      ? "All changes are synced."
                      : `${syncCount} pending changes · ${syncStatus === "offline" ? "waiting for connection" : syncStatus}`}
                  </p>
                  <div className="settings-buttons">
                    <button
                      className="secondary small"
                      onClick={() => void cloud.current?.sync()}
                    >
                      Sync now
                    </button>
                    <button
                      className="secondary small"
                      disabled={accountBusy}
                      onClick={() => void signOut()}
                    >
                      {accountBusy ? "Please wait…" : "Sign out"}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="caption">
                    Google sign-in and cross-device sync are available once
                    Supabase is connected.
                  </p>
                  <a className="secondary" href="/login">
                    Account sign-in <ArrowRight size={14} />
                  </a>
                </>
              )}
            </section>
            <label>
              Your name
              <input
                placeholder="What should we call you?"
                value={data.settings.name}
                maxLength={40}
                onChange={(e) =>
                  change((d) => {
                    d.settings.name = e.target.value;
                  })
                }
              />
            </label>
            <div className="setting-row">
              <span>
                <Moon size={18} />
                Dark appearance
              </span>
              <button
                role="switch"
                aria-checked={data.settings.theme === "dark"}
                aria-label="Dark appearance"
                className={`toggle ${data.settings.theme === "dark" ? "on" : ""}`}
                onClick={() =>
                  change((d) => {
                    d.settings.theme =
                      d.settings.theme === "dark" ? "light" : "dark";
                  })
                }
              >
                <i />
              </button>
            </div>
            <div className="setting-row">
              <span>
                <Bell size={18} />
                In-app reminders
              </span>
              <button
                role="switch"
                aria-checked={data.settings.reminders}
                aria-label="In-app reminders"
                className={`toggle ${data.settings.reminders ? "on" : ""}`}
                onClick={() =>
                  change((d) => {
                    d.settings.reminders = !d.settings.reminders;
                  })
                }
              >
                <i />
              </button>
            </div>
            <p className="caption">
              Reminders appear while the app is open. Closed-app notifications
              are not included.
            </p>
            <h3>Your data, in your hands</h3>
            <p className="caption">
              {account
                ? "Synced records are saved in your account. Export backups for an additional copy. Offline changes upload when you reconnect."
                : "This device holds your only copy. Export regular backups. Other devices do not sync automatically."}
            </p>
            <div className="settings-buttons">
              <button className="secondary" onClick={exportBackup}>
                <Download size={16} />
                Export backup
              </button>
              <button
                className="secondary"
                onClick={() => importRef.current?.click()}
              >
                <Upload size={16} />
                Restore backup
              </button>
              <input
                hidden
                ref={importRef}
                type="file"
                accept="application/json,.json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void restore(file);
                  e.target.value = "";
                }}
              />
            </div>
            <p className="caption">
              Last export:{" "}
              {data.settings.lastBackup
                ? new Date(data.settings.lastBackup).toLocaleString()
                : "Not yet — make your first backup"}
            </p>
            <h3>Take Onward with you</h3>
            <p className="caption">
              Install over HTTPS. In Chrome, use “Install app”. On iPhone, open
              in Safari, tap Share, then “Add to Home Screen”.
            </p>
            {install && (
              <button
                className="primary"
                onClick={async () => {
                  await (
                    install as Event & { prompt: () => Promise<void> }
                  ).prompt();
                  setInstall(null);
                }}
              >
                <Smartphone size={16} />
                Install Onward
              </button>
            )}
            <button
              className="secondary full-width"
              onClick={() => {
                setSettings(false);
                setTour(0);
              }}
            >
              <CircleHelp size={16} />
              Replay the quick walkthrough
            </button>
            <div className="privacy-note">
              <ShieldCheck size={18} />
              {account
                ? "Your cloud records belong to your account. Signing out clears its local cache on this device."
                : "No account. No backend. Your plans stay on this device."}
            </div>
          </div>
        </Modal>
      )}
      {importOpen && localPlans && (
        <Modal
          title="Import your local plans"
          onClose={() => setImportOpen(false)}
        >
          <div className="settings-content">
            <p>
              Move this device’s plans into {account?.email}. Your local copy
              and existing account records will be kept.
            </p>
            <div className="import-counts">
              <span>
                <strong>{localPlans.tasks.length}</strong>tasks
              </span>
              <span>
                <strong>{localPlans.goals.length}</strong>goals & resolutions
              </span>
              <span>
                <strong>{localPlans.habits.length}</strong>habits
              </span>
            </div>
            <p className="caption">
              This imports all records in your local workspace, including any
              sample records mixed with your own. Pure sample workspaces are not
              imported automatically.
            </p>
            <div className="modal-actions">
              <button
                className="text-button"
                onClick={() => setImportOpen(false)}
              >
                Cancel
              </button>
              <button
                className="primary"
                disabled={accountBusy}
                onClick={() => void importDevicePlans()}
              >
                {accountBusy ? "Importing…" : "Import local plans"}
              </button>
            </div>
          </div>
        </Modal>
      )}
      {tour !== null && (
        <Modal
          title="Welcome to your next chapter"
          onClose={() => finishTour()}
        >
          <div className="tour">
            <div className="tour-illustration">
              {tour === 0 ? (
                <Flag size={48} />
              ) : tour === 1 ? (
                <CalendarDays size={48} />
              ) : (
                <BookOpen size={48} />
              )}
              <Sparkles className="tour-sparkle" size={25} />
            </div>
            <span className="eyebrow">A LITTLE TOUR · {tour + 1} OF 3</span>
            <h2>
              {
                [
                  "Your direction. Your own pace.",
                  "Make a little room for today.",
                  "Notice your progress. Keep learning.",
                ][tour]
              }
            </h2>
            <p>
              {
                [
                  "Give your yearly resolutions a home. Add weekly goals and tasks, and connect them only when it makes sense.",
                  "Quickly add tasks, plan time on your calendar, and record what you actually did. Small habits have a place here, too.",
                  "Save learning notes, revisit topics, and look back on your week. Share a beautiful report when you feel like it.",
                ][tour]
              }
            </p>
            <div className="tour-dots">
              {[0, 1, 2].map((n) => (
                <i className={n === tour ? "active" : ""} key={n} />
              ))}
            </div>
            <p className="caption">
              <ShieldCheck size={13} />
              {account
                ? "Your plans sync to your account. Offline edits upload when you reconnect."
                : "Everything stays on this device. Backups keep it safe."}
            </p>
            {tour < 2 ? (
              <div className="modal-actions">
                <button className="text-button" onClick={() => finishTour()}>
                  Skip tour
                </button>
                <button className="primary" onClick={() => setTour(tour + 1)}>
                  Next <ArrowRight size={15} />
                </button>
              </div>
            ) : (
              <div className="tour-final">
                <button
                  className="primary full-width"
                  onClick={() => finishTour()}
                >
                  Start my own chapter <ArrowRight size={15} />
                </button>
              </div>
            )}
          </div>
        </Modal>
      )}
      {share && (
        <Modal
          title="A week worth celebrating"
          onClose={() => setShare(false)}
          wide
        >
          <div className="share-layout">
            <div
              className={`report-card ${shareFormat === "Post" ? "report-post" : ""}`}
              ref={reportRef}
            >
              <div className="report-brand">↗ onward.</div>
              <div className="report-kicker">MY WEEK IN PROGRESS</div>
              <h2>
                Small steps.
                <br />
                <em>Real progress.</em>
              </h2>
              <p>
                {formatDate(week)} – {formatDate(weekEnd)}, {week.slice(0, 4)}
              </p>
              <div className="report-metrics">
                <div>
                  <strong>{weekTasks.length}</strong>
                  <span>tasks completed</span>
                </div>
                <div>
                  <strong>
                    {weeklyGoals.filter((g) => g.status === "Achieved").length}
                  </strong>
                  <span>weekly goals achieved</span>
                </div>
                <div>
                  <strong>{duration(recordedMinutes)}</strong>
                  <span>time recorded</span>
                </div>
              </div>
              {shareDetails && (
                <div className="report-win">
                  <span>THIS WEEK’S WIN</span>
                  <p>
                    {weekTasks[0]?.title ||
                      weeklyGoals.find((g) => g.status === "Achieved")?.title ||
                      "I made time to reflect and begin again."}
                  </p>
                </div>
              )}
              <div className="report-bottom">
                <Leaf size={24} />
                <span>A little closer, every day.</span>
              </div>
              <div className="report-orbit" />
            </div>
            <div className="share-options">
              <h3>Your progress, your story.</h3>
              <p>
                Save an image or share it through your device. You choose where
                it goes.
              </p>
              <label>
                Image format
                <select
                  value={shareFormat}
                  onChange={(e) => setShareFormat(e.target.value)}
                >
                  <option>Story</option>
                  <option>Post</option>
                </select>
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={shareDetails}
                  onChange={(e) => setShareDetails(e.target.checked)}
                />
                Include a completed task title
              </label>
              <p className="caption">
                Names, learning notes and resolutions stay private. Check the
                preview before sharing.
              </p>
              <button
                className="primary full-width"
                disabled={sharing}
                onClick={() => void shareImage(false)}
              >
                <Download size={16} />
                {sharing ? "Creating image…" : "Save image"}
              </button>
              <button
                className="secondary full-width"
                disabled={sharing}
                onClick={() => void shareImage(true)}
              >
                <Share2 size={16} />
                Share your week
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
function DateNav({
  date,
  onChange,
  step,
  label,
}: {
  date: string;
  onChange: (d: string) => void;
  step: number;
  label: string;
}) {
  return (
    <div className="date-nav">
      <button
        className="icon-button"
        aria-label="Previous period"
        onClick={() => onChange(shiftDate(date, -step))}
      >
        <ChevronLeft size={17} />
      </button>
      <strong>{label}</strong>
      <button
        className="icon-button"
        aria-label="Next period"
        onClick={() => onChange(shiftDate(date, step))}
      >
        <ChevronRight size={17} />
      </button>
    </div>
  );
}
function EditorModal({
  editor,
  data,
  date,
  year,
  onClose,
  onSave,
  onDelete,
}: {
  editor: Editor;
  data: Data;
  date: string;
  year: number;
  onClose: () => void;
  onSave: (item: Task | Goal | Habit, kind: "task" | "goal" | "habit") => void;
  onDelete: (kind: "tasks" | "goals" | "habits", id: string) => void;
}) {
  const item = editor.item;
  const [title, setTitle] = useState(item?.title || ""),
    [day, setDay] = useState(
      item && "date" in item
        ? item.date
        : editor.kind === "task"
          ? editor.date || date
          : editor.kind === "goal" && editor.goalKind === "resolution"
            ? `${year}-01-01`
            : weekStart(date),
    ),
    [parent, setParent] = useState(
      item && "parent" in item
        ? item.parent
        : editor.kind === "task" || editor.kind === "goal"
          ? editor.parent || ""
          : "",
    ),
    [why, setWhy] = useState(item && "why" in item ? item.why : ""),
    [note, setNote] = useState(item && "note" in item ? item.note : ""),
    [status, setStatus] = useState<Goal["status"]>(
      item && "status" in item ? item.status : "Active",
    ),
    [start, setStart] = useState(item && "start" in item ? item.start : ""),
    [end, setEnd] = useState(item && "end" in item ? item.end : ""),
    [actualStart, setActualStart] = useState(
      item && "actualStart" in item ? item.actualStart : "",
    ),
    [actualEnd, setActualEnd] = useState(
      item && "actualEnd" in item ? item.actualEnd : "",
    ),
    [category, setCategory] = useState<Category>(
      item && "category" in item ? item.category : "Personal",
    ),
    [priority, setPriority] = useState(
      item && "priority" in item ? item.priority : false,
    ),
    [revise, setRevise] = useState(
      item && "revise" in item ? item.revise && !item.reviewed : false,
    ),
    [days, setDays] = useState(
      item && "days" in item ? item.days : [0, 1, 2, 3, 4, 5, 6],
    ),
    [formError, setFormError] = useState("");
  const overlap =
    editor.kind === "task" &&
    start &&
    end &&
    data.tasks.some(
      (t) =>
        t.id !== item?.id &&
        t.date === day &&
        t.start &&
        t.end &&
        t.start < end &&
        t.end > start,
    );
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    if (editor.kind === "task") {
      if (
        (start && !end) ||
        (!start && end) ||
        (actualStart && !actualEnd) ||
        (!actualStart && actualEnd)
      ) {
        setFormError("Enter both start and end times, or leave both empty.");
        return;
      }
      if (
        (start && end <= start) ||
        (actualStart && actualEnd <= actualStart)
      ) {
        setFormError(
          "End time must be after start time. Split overnight activities into two entries.",
        );
        return;
      }
      onSave(
        {
          id: item?.id || uid(),
          title: title.trim(),
          date: day,
          start,
          end,
          actualStart,
          actualEnd,
          category,
          priority,
          parent,
          note,
          revise,
          revisionDate:
            item && "revisionDate" in item ? item.revisionDate : day,
          reviewed: revise
            ? false
            : item && "reviewed" in item
              ? item.reviewed
              : false,
          done: item && "done" in item ? item.done : false,
          completedAt:
            item && "completedAt" in item ? item.completedAt : undefined,
        },
        "task",
      );
    } else if (editor.kind === "goal") {
      onSave(
        {
          id: item?.id || uid(),
          title: title.trim(),
          date: editor.goalKind === "weekly" ? weekStart(day) : day,
          why,
          note,
          status,
          parent: editor.goalKind === "resolution" ? "" : parent,
          kind: editor.goalKind,
        },
        "goal",
      );
    } else {
      if (!days.length) {
        setFormError("Choose at least one day.");
        return;
      }
      onSave(
        {
          id: item?.id || uid(),
          title: title.trim(),
          days,
          entries: item && "entries" in item ? item.entries : [],
        },
        "habit",
      );
    }
  }
  return (
    <Modal
      title={`${item ? "Edit" : "New"} ${editor.kind === "goal" ? (editor.goalKind === "resolution" ? "resolution" : "weekly goal") : editor.kind}`}
      onClose={onClose}
    >
      <form onSubmit={submit} className="editor-form">
        <label>
          {editor.kind === "task"
            ? "What would you like to do?"
            : editor.kind === "habit"
              ? "A small practice to return to"
              : editor.goalKind === "resolution"
                ? "What direction matters to you?"
                : "What would you like to achieve?"}
          <input
            autoFocus
            required
            maxLength={180}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              editor.kind === "task"
                ? "One small, meaningful step…"
                : editor.kind === "habit"
                  ? "Read for 15 minutes…"
                  : "Something worth making time for…"
            }
          />
        </label>
        {editor.kind !== "habit" && (
          <div className="form-grid">
            <label>
              {editor.kind === "goal" && editor.goalKind === "resolution"
                ? "Year"
                : "Date"}
              {editor.kind === "goal" && editor.goalKind === "resolution" ? (
                <input
                  type="number"
                  min="2000"
                  max="2100"
                  value={day.slice(0, 4)}
                  onChange={(e) => setDay(`${e.target.value}-01-01`)}
                />
              ) : (
                <input
                  required
                  type="date"
                  value={day}
                  onChange={(e) => setDay(e.target.value)}
                />
              )}
            </label>
            {editor.kind === "task" ? (
              <label>
                Category
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as Category)}
                >
                  {["Work", "Learning", "Personal", "Rest"].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            ) : (
              <label>
                Status
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as Goal["status"])}
                >
                  {(editor.goalKind === "resolution"
                    ? ["Active", "Achieved", "Paused"]
                    : ["Active", "Achieved", "Partial", "Paused"]
                  ).map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
        {editor.kind === "task" && (
          <>
            <details open={!!(start || actualStart)}>
              <summary>
                <Clock3 size={15} />
                Time planning <span>Optional</span>
              </summary>
              <div className="form-grid">
                <label>
                  Planned start
                  <input
                    type="time"
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                </label>
                <label>
                  Planned end
                  <input
                    type="time"
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                  />
                </label>
                <label>
                  Actual start
                  <input
                    type="time"
                    value={actualStart}
                    onChange={(e) => setActualStart(e.target.value)}
                  />
                </label>
                <label>
                  Actual end
                  <input
                    type="time"
                    value={actualEnd}
                    onChange={(e) => setActualEnd(e.target.value)}
                  />
                </label>
              </div>
              {overlap && (
                <p className="warning">
                  This overlaps another planned activity. You can still save it.
                </p>
              )}
            </details>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={priority}
                onChange={(e) => setPriority(e.target.checked)}
              />
              Highlight as a priority
            </label>
          </>
        )}
        {(editor.kind === "task" ||
          (editor.kind === "goal" && editor.goalKind === "weekly")) && (
          <details open={!!parent}>
            <summary>
              <Link2 size={15} />
              Supports a bigger intention <span>Optional</span>
            </summary>
            <select
              aria-label="Supports"
              value={parent}
              onChange={(e) => setParent(e.target.value)}
            >
              <option value="">Independent — no connection</option>
              {data.goals
                .filter(
                  (g) =>
                    g.id !== item?.id &&
                    (editor.kind === "task" ||
                      g.kind === "resolution" ||
                      g.kind === "plan"),
                )
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.kind === "resolution"
                      ? "Resolution"
                      : g.kind === "plan"
                        ? "90-day plan"
                        : "Weekly goal"}
                    : {g.title}
                  </option>
                ))}
            </select>
            {parent && data.goals.find((g) => g.id === parent)?.parent && (
              <p className="caption">
                Also supports:{" "}
                {
                  data.goals.find(
                    (g) =>
                      g.id === data.goals.find((p) => p.id === parent)?.parent,
                  )?.title
                }
              </p>
            )}
          </details>
        )}
        {editor.kind === "goal" && (
          <label>
            Why this matters <span className="optional">Optional</span>
            <textarea
              value={why}
              onChange={(e) => setWhy(e.target.value)}
              placeholder="A reason to come back to…"
            />
          </label>
        )}
        {editor.kind !== "habit" && (
          <details open={!!note}>
            <summary>
              {editor.kind === "task" ? (
                <BookOpen size={15} />
              ) : (
                <Pencil size={15} />
              )}{" "}
              {editor.kind === "task" ? "Learning note" : "Progress note"}{" "}
              <span>Optional</span>
            </summary>
            <textarea
              aria-label={
                editor.kind === "task" ? "Learning note" : "Progress note"
              }
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                editor.kind === "task"
                  ? "What did you learn? What would help to revisit?"
                  : "What has moved forward?"
              }
            />
            {editor.kind === "task" && (
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={revise}
                  onChange={(e) => setRevise(e.target.checked)}
                />
                Revise later
              </label>
            )}
          </details>
        )}
        {editor.kind === "habit" && (
          <>
            <label>Repeat on</label>
            <div className="day-picker">
              {["S", "M", "T", "W", "T", "F", "S"].map((s, i) => (
                <button
                  type="button"
                  aria-label={
                    [
                      "Sunday",
                      "Monday",
                      "Tuesday",
                      "Wednesday",
                      "Thursday",
                      "Friday",
                      "Saturday",
                    ][i]
                  }
                  aria-pressed={days.includes(i)}
                  className={days.includes(i) ? "selected" : ""}
                  key={i}
                  onClick={() =>
                    setDays(
                      days.includes(i)
                        ? days.filter((n) => n !== i)
                        : [...days, i],
                    )
                  }
                >
                  {s}
                </button>
              ))}
            </div>
          </>
        )}
        {formError && (
          <p role="alert" className="warning">
            {formError}
          </p>
        )}
        <div className="modal-actions">
          {item ? (
            <button
              type="button"
              className="danger-button"
              onClick={() =>
                onDelete(
                  editor.kind === "task"
                    ? "tasks"
                    : editor.kind === "goal"
                      ? "goals"
                      : "habits",
                  item.id,
                )
              }
            >
              <Trash2 size={15} />
              Delete
            </button>
          ) : (
            <button type="button" className="text-button" onClick={onClose}>
              Cancel
            </button>
          )}
          <button className="primary" type="submit">
            <Check size={16} />
            Save{" "}
            {editor.kind === "goal"
              ? editor.goalKind === "resolution"
                ? "resolution"
                : "goal"
              : editor.kind}
          </button>
        </div>
      </form>
    </Modal>
  );
}
