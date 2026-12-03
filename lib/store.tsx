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

type Status = "loading" | "anon" | "ready";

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

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [me, setMe] = useState<Member | null>(null);
  const [data, setData] = useState<Data>(emptyData);
  const [entriesFrom, setEntriesFrom] = useState(addDays(todayISO(), -INITIAL_DAYS));
  const [notice, setNotice] = useState<string | null>(null);
  const meRef = useRef<Member | null>(null);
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
        setStatus("anon");
      }
      setNotice(err?.message ?? "Something went wrong");
      return null;
    }
  }, []);

  // ---------- loaders ----------
  const loadEntries = useCallback(async (from: string) => {
    const isAdmin = meRef.current && ["Owner", "Admin"].includes(meRef.current.role);
    const days = wsRef.current.lockAfterDays;
    const lockBefore = !isAdmin && days > 0 ? new Date(Date.now() - days * 86400000) : null;
    const res = await api("GET", `/time-entries?member=all&from=${from}&to=${addDays(todayISO(), 1)}`);
    const all: any[] = res.entries;
    const running = all.filter((e) => !e.end);
    const myId = meRef.current?.id;
    setData((d) => ({
      ...d,
      entries: all.filter((e) => e.end).map((e) => M.toEntry(e, lockBefore)),
      liveTimers: Object.fromEntries(running.map((e) => [M.toEntry(e, null).memberId, M.toTimer(e)])),
      timer: running.find((e) => (e.member?.id ?? e.member) === myId) ? M.toTimer(running.find((e) => (e.member?.id ?? e.member) === myId)) : null,
    }));
  }, []);

  const loaders = useMemo(() => ({
    workspace: async () => {
      const { workspace } = await api("GET", "/workspace");
      setData((d) => ({ ...d, workspace: M.toWorkspace(workspace) }));
    },
    members: async () => {
      const { members } = await api("GET", "/members");
      setData((d) => ({ ...d, members: members.map(M.toMember) }));
    },
    teams: async () => {
      const { teams } = await api("GET", "/teams");
      setData((d) => ({ ...d, teams: teams.map(M.toTeam) }));
    },
    clients: async () => {
      const { clients } = await api("GET", "/clients");
      setData((d) => ({ ...d, clients: clients.map(M.toClient) }));
    },
    projects: async () => {
      const { projects } = await api("GET", "/projects?archived=all");
      setData((d) => ({ ...d, projects: projects.map(M.toProject) }));
    },
    tags: async () => {
      const { tags } = await api("GET", "/tags");
      setData((d) => ({ ...d, tags: tags.map(M.toTag) }));
    },
    tasks: async () => {
      const { tasks } = await api("GET", "/tasks");
      setData((d) => ({ ...d, tasks: tasks.map(M.toTask) }));
    },
    entries: () => loadEntries(fromRef.current),
    timer: () => loadEntries(fromRef.current),
  }), [loadEntries]);

  const refresh = useCallback(async (...keys: (Collection | "timer" | "workspace")[]) => {
    const unique = [...new Set(keys.map((k) => (k === "timer" ? "entries" : k)))] as (keyof typeof loaders)[];
    await attempt(() => Promise.all(unique.map((k) => loaders[k]())));
  }, [attempt, loaders]);

  const bootstrap = useCallback(async () => {
    try {
      const { user, workspace } = await api("GET", "/auth/me");
      const member = M.toMember(user);
      meRef.current = member;
      wsRef.current = M.toWorkspace(workspace);
      setMe(member);
      setData((d) => ({ ...d, workspace: wsRef.current }));
      await Promise.all([
        loaders.members(), loaders.teams(), loaders.clients(), loaders.projects(), loaders.tags(), loaders.tasks(),
        loadEntries(fromRef.current),
      ]);
      setStatus("ready");
    } catch {
      tokenStore.clear();
      setStatus("anon");
    }
  }, [loaders, loadEntries]);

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

  const startTimer = useCallback(async (t: Omit<RunningTimer, "startedAt">) => {
    const res = await attempt(() => api("POST", "/timer/start", {
      description: t.description || undefined, task: t.taskId, project: t.projectId, ...(t.tagIds.length ? { tags: t.tagIds } : {}),
    }));
    await refresh("entries");
    return res !== null;
  }, [attempt, refresh]);

  const stopTimer = useCallback(async () => {
    const res = await attempt(() => api("POST", "/timer/stop"));
    await refresh("entries", "tasks");
    if (res?.discarded) setNotice("Timer ran for less than a minute, so it wasn't saved");
    return res !== null;
  }, [attempt, refresh]);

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
      login, register, acceptInvite, logout,
      add, update, remove, bulkEntries, setWorkspace, updateProfile, resendInvite, startTimer, stopTimer,
      ensureEntriesFrom, refresh, notice, notify,
      projectById: (id) => data.projects.find((p) => p.id === id),
      clientById: (id) => data.clients.find((c) => c.id === id),
      memberById: (id) => data.members.find((m) => m.id === id),
      taskById: (id) => data.tasks.find((t) => t.id === id),
      tagById: (id) => data.tags.find((t) => t.id === id),
    } as Store;
  }, [data, status, me, entriesFrom, login, register, acceptInvite, logout, add, update, remove, bulkEntries,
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
