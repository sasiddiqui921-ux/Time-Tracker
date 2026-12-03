"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api, tokenStore } from "./api";
import * as M from "./mappers";
import type { Client, Member, Project, RunningTimer, Tag, Task, Team, TimeEntry, Workspace } from "./types";
import { addDays, todayISO } from "./utils";

/* eslint-disable @typescript-eslint/no-explicit-any */

type Collection = "clients" | "projects" | "members" | "teams" | "tags" | "tasks" | "entries";

interface Data {
  workspace: Workspace;
  members: Member[];
  teams: Team[];
  clients: Client[];
  projects: Project[];
  tags: Tag[];
  tasks: Task[];
  entries: TimeEntry[];
  timer: RunningTimer | null;
  /** Running timers of everyone the user can see, keyed by member id. */
  liveTimers: Record<string, RunningTimer>;
}

export interface LiveSession {
  me: Member;
  data: Data;
}

/** offline = logged in, but the server couldn't be reached to load data (the session is kept). */
type Status = "loading" | "anon" | "ready" | "offline";

interface Store extends Data {
  status: Status;
  currentUserId: string;
  me: Member;
  isAdmin: boolean;
  isManager: boolean;
  entriesFrom: string; // earliest day loaded into `entries`
  // auth
  login: (email: string, password: string) => Promise<string | null>;
  register: (workspaceName: string, name: string, email: string, password: string) => Promise<string | null>;
  acceptInvite: (token: string, password: string, name?: string) => Promise<string | null>;
  logout: () => void;
  /** Try loading again after status "offline". */
  retry: () => void;
  // data
  add: <K extends Collection>(key: K, item: any) => Promise<any | null>;
  update: <K extends Collection>(key: K, id: string, patch: any) => Promise<boolean>;
  remove: <K extends Collection>(key: K, ids: string[]) => Promise<boolean>;
  bulkEntries: (ids: string[], action: "update" | "delete" | "addTag" | "setWorkType", extra?: { patch?: any; tag?: string }) => Promise<boolean>;
  setWorkspace: (patch: Partial<Workspace>) => Promise<boolean>;
  updateProfile: (patch: { name?: string; title?: string; email?: string }) => Promise<boolean>;
  resendInvite: (memberId: string) => Promise<string | null>;
  startTimer: (t: Omit<RunningTimer, "startedAt">) => Promise<boolean>;
  stopTimer: () => Promise<boolean>;
  ensureEntriesFrom: (date: string) => void;
  refresh: (...keys: (Collection | "timer" | "workspace")[]) => Promise<void>;
  notice: string | null;
  notify: (msg: string) => void;
  // lookups
  projectById: (id: string | null) => Project | undefined;
  clientById: (id: string | null) => Client | undefined;
  memberById: (id: string | null) => Member | undefined;
  taskById: (id: string | null) => Task | undefined;
  tagById: (id: string) => Tag | undefined;
}

const INITIAL_DAYS = 42;
const ENDPOINT: Record<Exclude<Collection, "entries">, string> = {
  clients: "/clients", projects: "/projects", members: "/members", teams: "/teams", tags: "/tags", tasks: "/tasks",
};
const TO_API: Record<Collection, (x: any, existing?: any) => any> = {
  clients: M.fromClient, projects: M.fromProject, members: M.fromMember, teams: M.fromTeam,
  tags: M.fromTag, tasks: M.fromTask, entries: M.fromEntry,
};

const emptyData = (): Data => ({
  workspace: M.toWorkspace({ name: "" }), members: [], teams: [], clients: [], projects: [], tags: [], tasks: [],
  entries: [], timer: null, liveTimers: {},
});

const Ctx = createContext<Store | null>(null);

/** Everything loaded right after login, in one request. */
const BOOT_KEYS = ["members", "teams", "clients", "projects", "tags", "tasks", "entries"] as const;

/** Last loaded data, so returning visits render instantly while fresh data loads. Cleared on logout. */
const CACHE_KEY = "timetrack-cache";
const snapshotCache = {
  get: (): { token: string | null; from: string; snap: any } | null => {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) ?? "null"); } catch { return null; }
  },
  set: (v: unknown) => { try { localStorage.setItem(CACHE_KEY, JSON.stringify(v)); } catch { /* storage full: skip */ } },
  clear: () => { try { localStorage.removeItem(CACHE_KEY); } catch { /* ignore */ } },
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [me, setMe] = useState<Member | null>(null);
  const [data, setData] = useState<Data>(emptyData);
  const [entriesFrom, setEntriesFrom] = useState(addDays(todayISO(), -INITIAL_DAYS));
  const [notice, setNotice] = useState<string | null>(null);
  const meRef = useRef<Member | null>(null);
  /** Bumped on every entries load and timer change; a load whose number is no longer current is stale and ignored. */
  const entriesSeq = useRef(0);
  const fromRef = useRef(entriesFrom);
  const wsRef = useRef<Workspace>(data.workspace);
  meRef.current = me;
  fromRef.current = entriesFrom;
  wsRef.current = data.workspace;

  const notify = useCallback((msg: string) => setNotice(msg), []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  /** Runs an API call; on failure shows the error and returns null instead of throwing. */
  const attempt = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    try {
      return await fn();
    } catch (err: any) {
      if (err?.status === 401 && tokenStore.get()) {
        tokenStore.clear();
        snapshotCache.clear();
        setStatus("anon");
      }
      setNotice(err?.message ?? "Something went wrong");
      return null;
    }
  }, []);

  // ---------- loaders ----------
  // Each source = the API path to read + how to put its response into state. They can be fetched one
  // at a time (refresh) or many together in one round trip through POST /api/batch (login, page load).
  type Key = Collection | "workspace";
  const applyEntries = useCallback((res: any, d: Data): Data => {
    const isAdmin = meRef.current && ["Owner", "Admin"].includes(meRef.current.role);
    const days = wsRef.current.lockAfterDays;
    const lockBefore = !isAdmin && days > 0 ? new Date(Date.now() - days * 86400000) : null;
    const all: any[] = res.entries;
    const running = all.filter((e) => !e.end);
    const myId = meRef.current?.id;
    const mine = running.find((e) => (e.member?.id ?? e.member) === myId);
    return {
      ...d,
      entries: all.filter((e) => e.end).map((e) => M.toEntry(e, lockBefore)),
      liveTimers: Object.fromEntries(running.map((e) => [M.toEntry(e, null).memberId, M.toTimer(e)])),
      timer: mine ? M.toTimer(mine) : null,
    };
  }, []);

  const sources = useMemo(() => {
    const s: Record<Key, { path: (from: string) => string; apply: (res: any, d: Data) => Data }> = {
      workspace: { path: () => "/workspace", apply: (r, d) => ({ ...d, workspace: M.toWorkspace(r.workspace) }) },
      members: { path: () => "/members", apply: (r, d) => ({ ...d, members: r.members.map(M.toMember) }) },
      teams: { path: () => "/teams", apply: (r, d) => ({ ...d, teams: r.teams.map(M.toTeam) }) },
      clients: { path: () => "/clients", apply: (r, d) => ({ ...d, clients: r.clients.map(M.toClient) }) },
      projects: { path: () => "/projects?archived=all", apply: (r, d) => ({ ...d, projects: r.projects.map(M.toProject) }) },
      tags: { path: () => "/tags", apply: (r, d) => ({ ...d, tags: r.tags.map(M.toTag) }) },
      tasks: { path: () => "/tasks", apply: (r, d) => ({ ...d, tasks: r.tasks.map(M.toTask) }) },
      entries: { path: (from) => `/time-entries?member=all&from=${from}&to=${addDays(todayISO(), 1)}`, apply: applyEntries },
    };
    return s;
  }, [applyEntries]);

  const loadEntries = useCallback(async (from: string) => {
    const seq = ++entriesSeq.current;
    const res = await api("GET", sources.entries.path(from));
    if (seq === entriesSeq.current) setData((d) => sources.entries.apply(res, d));
  }, [sources]);

  /** Fetches several sources in one request and applies them in one state update. */
  const loadMany = useCallback(async (keys: Key[]) => {
    if (keys.length === 1 && keys[0] === "entries") return loadEntries(fromRef.current);
    if (keys.length === 1) {
      const res = await api("GET", sources[keys[0]].path(fromRef.current));
      setData((d) => sources[keys[0]].apply(res, d));
      return;
    }
    const seq = keys.includes("entries") ? ++entriesSeq.current : 0;
    const paths = keys.map((k) => sources[k].path(fromRef.current));
    const { results } = await api("POST", "/batch", { paths });
    setData((d) => keys.reduce((acc, k, i) => {
      if (results[paths[i]]?.error) return acc;
      if (k === "entries" && seq !== entriesSeq.current) return acc; // a newer change already happened
      return sources[k].apply(results[paths[i]], acc);
    }, d));
  }, [sources, loadEntries]);

  const refresh = useCallback(async (...keys: (Collection | "timer" | "workspace")[]) => {
    const unique = [...new Set(keys.map((k) => (k === "timer" ? "entries" : k)))] as Key[];
    await attempt(() => loadMany(unique));
  }, [attempt, loadMany]);

  /** Applies a full /batch response (fresh from the server or from the local cache). */
  const applySnapshot = useCallback((snap: { user: any; workspace: any; results: Record<string, any> }) => {
    const member = M.toMember(snap.user);
    meRef.current = member;
    wsRef.current = M.toWorkspace(snap.workspace);
    let next: Data = { ...emptyData(), workspace: wsRef.current };
    for (const k of BOOT_KEYS) {
      const body = snap.results[sources[k].path(fromRef.current)];
      if (body && !body.error) next = sources[k].apply(body, next);
    }
    setMe(member);
    setData(next);
  }, [sources]);

  const bootstrap = useCallback(async () => {
    // Show the last loaded data immediately, then replace it with fresh data.
    const cached = snapshotCache.get();
    if (cached && cached.from === fromRef.current && cached.token === tokenStore.get()) {
      try {
        applySnapshot(cached.snap);
        setStatus("ready");
      } catch {
        snapshotCache.clear();
      }
    }
    const paths = BOOT_KEYS.map((k) => sources[k].path(fromRef.current));
    // A few quick retries ride out network blips and slow server cold starts.
    for (let attemptNo = 0; ; attemptNo++) {
      try {
        const snap = await api("POST", "/batch", { paths });
        applySnapshot(snap);
        setStatus("ready");
        snapshotCache.set({ token: tokenStore.get(), from: fromRef.current, snap });
        return;
      } catch (err: any) {
        // Sign out only when the server rejects the session itself.
        if (err?.status === 401 || err?.status === 403) {
          tokenStore.clear();
          snapshotCache.clear();
          setStatus("anon");
          return;
        }
        if (attemptNo < 2) {
          await new Promise((r) => setTimeout(r, 800 * (attemptNo + 1)));
          continue;
        }
        if (cached) setNotice("Couldn't refresh data. Showing what was loaded last time.");
        else setStatus("offline");
        return;
      }
    }
  }, [sources, applySnapshot]);

  useEffect(() => {
    if (tokenStore.get()) bootstrap();
    else setStatus("anon");
  }, [bootstrap]);

  // Keep team status / running timers fresh
  useEffect(() => {
    if (status !== "ready") return;
    const id = setInterval(() => { loadEntries(fromRef.current).catch(() => {}); }, 60000);
    return () => clearInterval(id);
  }, [status, loadEntries]);

  // ---------- auth ----------
  const startSession = useCallback(async (path: string, body: unknown) => {
    try {
      const { token } = await api("POST", path, body);
      tokenStore.set(token);
      setStatus("loading");
      await bootstrap();
      return null;
    } catch (err: any) {
      return err?.message ?? "Something went wrong";
    }
  }, [bootstrap]);

  const login = useCallback((email: string, password: string) => startSession("/auth/login", { email, password }), [startSession]);
  const register = useCallback((workspaceName: string, name: string, email: string, password: string) =>
    startSession("/auth/register", { workspaceName, name, email, password }), [startSession]);
  const acceptInvite = useCallback((token: string, password: string, name?: string) =>
    startSession("/auth/accept-invite", { token, password, ...(name ? { name } : {}) }), [startSession]);
  const logout = useCallback(() => {
    tokenStore.clear();
    snapshotCache.clear();
    setMe(null);
    setData(emptyData());
    setStatus("anon");
  }, []);

  // ---------- mutations ----------
  const add = useCallback(async (key: Collection, item: any) => {
    const res = await attempt(async () => {
      if (key === "entries") {
        const body = M.fromEntry(item);
        if (item.memberId && item.memberId !== meRef.current?.id) body.member = item.memberId;
        return api("POST", "/time-entries", body);
      }
      if (key === "members") return api("POST", "/members/invite", M.fromMember(item));
      return api("POST", ENDPOINT[key], TO_API[key](item));
    });
    if (res !== null) await refresh(key, ...(key === "tasks" || key === "entries" ? (["projects", "tags"] as const) : []));
    return res;
  }, [attempt, refresh]);

  const update = useCallback(async (key: Collection, id: string, patch: any) => {
    const res = await attempt(() => {
      if (key === "entries") {
        const existing = data.entries.find((e) => e.id === id);
        return api("PATCH", `/time-entries/${id}`, M.fromEntry(patch, existing));
      }
      return api("PATCH", `${ENDPOINT[key]}/${id}`, TO_API[key](patch));
    });
    if (res !== null) await refresh(key, ...(key === "entries" ? (["tasks"] as const) : []));
    return res !== null;
  }, [attempt, refresh, data.entries]);

  const remove = useCallback(async (key: Collection, ids: string[]) => {
    const res = await attempt(() => (key === "entries" && ids.length > 1
      ? api("POST", "/time-entries/bulk", { ids, action: "delete" })
      : Promise.all(ids.map((id) => api("DELETE", `${key === "entries" ? "/time-entries" : ENDPOINT[key as Exclude<Collection, "entries">]}/${id}`)))));
    await refresh(key);
    return res !== null;
  }, [attempt, refresh]);

  const bulkEntries = useCallback(async (ids: string[], action: "update" | "delete" | "addTag" | "setWorkType", extra: { patch?: any; tag?: string } = {}) => {
    const patch = extra.patch ? M.fromEntry(extra.patch) : undefined;
    const res = await attempt(() => api("POST", "/time-entries/bulk", { ids, action, ...(patch ? { patch } : {}), ...(extra.tag ? { tag: extra.tag } : {}) }));
    await refresh("entries");
    return res !== null;
  }, [attempt, refresh]);

  const setWorkspace = useCallback(async (patch: Partial<Workspace>) => {
    const res = await attempt(() => api("PATCH", "/workspace", M.fromWorkspace(patch)));
    if (res) setData((d) => ({ ...d, workspace: M.toWorkspace(res.workspace) }));
    return res !== null;
  }, [attempt]);

  const updateProfile = useCallback(async (patch: { name?: string; title?: string; email?: string }) => {
    const res = await attempt(() => api("PATCH", "/auth/me", patch));
    if (res) {
      setMe(M.toMember(res.user));
      await refresh("members");
    }
    return res !== null;
  }, [attempt, refresh]);

  const resendInvite = useCallback(async (memberId: string) => {
    const res = await attempt(() => api("POST", `/members/${memberId}/resend-invite`));
    return res?.inviteUrl ?? null;
  }, [attempt]);

  /** Puts a just-finished entry from the server into the list right away (replacing any older copy). */
  const withEntry = (d: Data, e: any): Data => {
    const entry = M.toEntry(e, null);
    return { ...d, entries: [...d.entries.filter((x) => x.id !== entry.id), entry] };
  };
  const withoutMyLive = (d: Data): Data => {
    const live = { ...d.liveTimers };
    if (meRef.current) delete live[meRef.current.id];
    return { ...d, liveTimers: live };
  };

  const startTimer = useCallback(async (t: Omit<RunningTimer, "startedAt">) => {
    // Show the timer at 0:00:00 immediately; the server's reply then fixes the exact start.
    entriesSeq.current++;
    setData((d) => ({ ...d, timer: { ...t, startedAt: Date.now() } }));
    const res = await attempt(() => api("POST", "/timer/start", {
      description: t.description || undefined, task: t.taskId, project: t.projectId, ...(t.tagIds.length ? { tags: t.tagIds } : {}),
    }));
    entriesSeq.current++;
    if (!res) {
      await refresh("entries");
      return false;
    }
    const timer = M.toTimer(res.timer);
    setData((d) => {
      let next: Data = { ...d, timer, liveTimers: meRef.current ? { ...d.liveTimers, [meRef.current.id]: timer } : d.liveTimers };
      if (res.stopped) next = withEntry(next, res.stopped); // a timer that was already running got stopped
      return next;
    });
    refresh("tasks");
    return true;
  }, [attempt, refresh]);

  const stopTimer = useCallback(async () => {
    entriesSeq.current++;
    const before = data.timer;
    setData((d) => withoutMyLive({ ...d, timer: null }));
    const res = await attempt(() => api("POST", "/timer/stop"));
    entriesSeq.current++;
    if (!res) {
      // e.g. the timer was already stopped on another device: show the real state
      if (!before) return false;
      await refresh("entries");
      return false;
    }
    if (res.entry) setData((d) => withEntry(d, res.entry));
    else if (res.discarded) setNotice("Timer stopped after less than 5 seconds, so it wasn't saved");
    refresh("tasks", "projects");
    return true;
  }, [attempt, refresh, data.timer]);

  const ensureEntriesFrom = useCallback((date: string) => {
    if (date >= fromRef.current) return;
    const from = addDays(date, -14);
    fromRef.current = from;
    setEntriesFrom(from);
    attempt(() => loadEntries(from));
  }, [attempt, loadEntries]);

  const value = useMemo<Store>(() => {
    const isAdmin = !!me && ["Owner", "Admin"].includes(me.role);
    return {
      ...data,
      status,
      currentUserId: me?.id ?? "",
      me: me ?? M.toMember({ id: "", name: "", email: "", role: "User", color: "#9aa1aa", active: true }),
      isAdmin,
      isManager: isAdmin || me?.role === "Manager",
      entriesFrom,
      login, register, acceptInvite, logout, retry: () => { setStatus("loading"); bootstrap(); },
      add, update, remove, bulkEntries, setWorkspace, updateProfile, resendInvite, startTimer, stopTimer,
      ensureEntriesFrom, refresh, notice, notify,
      projectById: (id) => data.projects.find((p) => p.id === id),
      clientById: (id) => data.clients.find((c) => c.id === id),
      memberById: (id) => data.members.find((m) => m.id === id),
      taskById: (id) => data.tasks.find((t) => t.id === id),
      tagById: (id) => data.tags.find((t) => t.id === id),
    } as Store;
  }, [data, status, me, entriesFrom, bootstrap, login, register, acceptInvite, logout, add, update, remove, bulkEntries,
    setWorkspace, updateProfile, resendInvite, startTimer, stopTimer, ensureEntriesFrom, refresh, notice, notify]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStore must be used inside StoreProvider");
  return v;
}

export function entryMinutes(e: TimeEntry) {
  return e.end - e.start;
}
