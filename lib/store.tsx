"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import * as seed from "./data";
import type { Client, Member, Project, RunningTimer, Tag, Task, Team, TimeEntry, Workspace } from "./types";
import { todayISO, uid } from "./utils";

interface State {
  clients: Client[];
  projects: Project[];
  members: Member[];
  teams: Team[];
  tags: Tag[];
  tasks: Task[];
  entries: TimeEntry[];
  workspace: Workspace;
  timer: RunningTimer | null;
}

type Collection = "clients" | "projects" | "members" | "teams" | "tags" | "tasks" | "entries";
type ItemOf<K extends Collection> = State[K][number];

interface Store extends State {
  currentUserId: string;
  me: Member;
  add: <K extends Collection>(key: K, item: Omit<ItemOf<K>, "id">) => ItemOf<K>;
  update: <K extends Collection>(key: K, id: string, patch: Partial<ItemOf<K>>) => void;
  remove: <K extends Collection>(key: K, ids: string[]) => void;
  setWorkspace: (patch: Partial<Workspace>) => void;
  startTimer: (t: Omit<RunningTimer, "startedAt">) => void;
  stopTimer: () => void;
  resetDemo: () => void;
  // lookups
  projectById: (id: string | null) => Project | undefined;
  clientById: (id: string | null) => Client | undefined;
  memberById: (id: string | null) => Member | undefined;
  taskById: (id: string | null) => Task | undefined;
  tagById: (id: string) => Tag | undefined;
}

const STORAGE_KEY = "timetrack-demo-v1";

function initialState(): State {
  return {
    clients: seed.clients,
    projects: seed.projects,
    members: seed.members,
    teams: seed.teams,
    tags: seed.tags,
    tasks: seed.tasks,
    entries: seed.buildEntries(),
    workspace: seed.workspace,
    timer: null,
  };
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>(initialState);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as State & { savedOn?: string };
        // Dummy data is relative to "today"; regenerate if saved on another day.
        if (saved.savedOn === todayISO()) setState(saved);
        else setState(initialState());
      } else {
        setState(initialState());
      }
    } catch {
      /* ignore */
    }
    loaded.current = true;
    setReady(true);
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, savedOn: todayISO() }));
  }, [state]);

  const add = useCallback(<K extends Collection>(key: K, item: Omit<ItemOf<K>, "id">) => {
    const full = { ...item, id: uid(key.slice(0, 1)) } as ItemOf<K>;
    setState((s) => ({ ...s, [key]: [...(s[key] as ItemOf<K>[]), full] }));
    return full;
  }, []);

  const update = useCallback(<K extends Collection>(key: K, id: string, patch: Partial<ItemOf<K>>) => {
    setState((s) => ({
      ...s,
      [key]: (s[key] as ItemOf<K>[]).map((x) => (x.id === id ? { ...x, ...patch } : x)),
    }));
  }, []);

  const remove = useCallback(<K extends Collection>(key: K, ids: string[]) => {
    setState((s) => ({ ...s, [key]: (s[key] as ItemOf<K>[]).filter((x) => !ids.includes(x.id)) }));
  }, []);

  const setWorkspace = useCallback((patch: Partial<Workspace>) => {
    setState((s) => ({ ...s, workspace: { ...s.workspace, ...patch } }));
  }, []);

  const startTimer = useCallback((t: Omit<RunningTimer, "startedAt">) => {
    setState((s) => ({ ...s, timer: { ...t, startedAt: Date.now() } }));
  }, []);

  const stopTimer = useCallback(() => {
    setState((s) => {
      if (!s.timer) return s;
      const startD = new Date(s.timer.startedAt);
      const now = new Date();
      const start = startD.getHours() * 60 + startD.getMinutes();
      let end = now.getHours() * 60 + now.getMinutes();
      if (end <= start) end = start + 1;
      const project = s.projects.find((p) => p.id === s.timer!.projectId);
      const entry: TimeEntry = {
        id: uid("e"),
        memberId: seed.CURRENT_USER_ID,
        date: todayISO(),
        start,
        end,
        taskId: s.timer.taskId,
        description: s.timer.description || "(no description)",
        projectId: s.timer.projectId,
        tagIds: s.timer.tagIds,
        billable: project?.billable ?? false,
        isBreak: false,
        locked: false,
      };
      return { ...s, timer: null, entries: [...s.entries, entry] };
    });
  }, []);

  const resetDemo = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setState(initialState());
  }, []);

  const value = useMemo<Store>(() => {
    const me = state.members.find((m) => m.id === seed.CURRENT_USER_ID)!;
    return {
      ...state,
      currentUserId: seed.CURRENT_USER_ID,
      me,
      add,
      update,
      remove,
      setWorkspace,
      startTimer,
      stopTimer,
      resetDemo,
      projectById: (id) => state.projects.find((p) => p.id === id),
      clientById: (id) => state.clients.find((c) => c.id === id),
      memberById: (id) => state.members.find((m) => m.id === id),
      taskById: (id) => state.tasks.find((t) => t.id === id),
      tagById: (id) => state.tags.find((t) => t.id === id),
    };
  }, [state, add, update, remove, setWorkspace, startTimer, stopTimer, resetDemo]);

  // The app is client-only demo data tied to the browser's "today": render after mount.
  if (!ready) return <div style={{ padding: 40, color: "#8a919b" }}>Loading…</div>;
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
