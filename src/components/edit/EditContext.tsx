"use client";
// Edit mode for signed-in admins: the public site itself becomes editable.
// Visitors only get this small file; editing code is loaded once an admin is detected.

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { DirtyRow } from "@/lib/admin";
import { AUTH_STORAGE_KEY, EDITING_STORAGE_KEY } from "@/lib/shared";

export type SaveState = "saved" | "pending" | "saving" | "error";

type EditContextValue = {
  isAdmin: boolean;
  editing: boolean;
  finishing: boolean;
  justSaved: boolean;
  saveState: SaveState;
  startEditing: () => void;
  save: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Mark a row whose Croatian text changed, so it is translated when editing ends. */
  markDirty: (row: DirtyRow) => void;
  /** Refresh the public site a few seconds after the last change. */
  scheduleRefresh: () => void;
  registerSaver: (key: string, flush: () => Promise<void>) => () => void;
  reportState: (key: string, state: SaveState | null) => void;
};

const EditContext = createContext<EditContextValue | null>(null);

export function useEdit(): EditContextValue {
  const ctx = useContext(EditContext);
  if (!ctx) throw new Error("useEdit must be used inside <EditProvider>");
  return ctx;
}

const EDITING_KEY = EDITING_STORAGE_KEY;
const REFRESH_DELAY = 4000;

const admin = () => import("@/lib/admin");

export function EditProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() ?? "/hr";
  const [isAdmin, setIsAdmin] = useState(false);
  const [editing, setEditing] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  // "✓ Spremljeno" after the Spremi button, until the next change
  const [justSaved, setJustSaved] = useState(false);

  const savers = useRef(new Map<string, () => Promise<void>>());
  const states = useRef(new Map<string, SaveState>());
  const dirty = useRef(new Map<string, DirtyRow>());
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Detect an admin login (only touches Supabase if this browser has ever signed in).
  useEffect(() => {
    if (!localStorage.getItem(AUTH_STORAGE_KEY)) return;
    let cancelled = false;
    admin()
      .then((m) => m.isAdmin())
      .then((ok) => {
        if (cancelled) return;
        setIsAdmin(ok);
        setEditing(ok && sessionStorage.getItem(EDITING_KEY) === "1");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Warn before closing the tab while something is unsaved.
  useEffect(() => {
    if (saveState === "saved") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saveState]);

  const scheduleRefresh = useCallback(() => {
    clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => void admin().then((m) => m.revalidate()), REFRESH_DELAY);
  }, []);

  const reportState = useCallback((key: string, state: SaveState | null) => {
    if (state === null) states.current.delete(key);
    else states.current.set(key, state);
    const all = [...states.current.values()];
    if (all.some((st) => st !== "saved")) setJustSaved(false);
    setSaveState(
      all.includes("error") ? "error" : all.includes("saving") ? "saving" : all.includes("pending") ? "pending" : "saved",
    );
  }, []);

  const registerSaver = useCallback((key: string, flush: () => Promise<void>) => {
    savers.current.set(key, flush);
    return () => {
      savers.current.delete(key);
    };
  }, []);

  const markDirty = useCallback((row: DirtyRow) => {
    dirty.current.set(`${row.table}:${row.id}`, row);
  }, []);

  const startEditing = useCallback(() => {
    // Editors write in Croatian; switch to the Croatian version of the page.
    const [, lang, ...rest] = pathname.split("/");
    if (lang !== "hr") router.push(`/hr${rest.length ? `/${rest.join("/")}` : ""}`);
    sessionStorage.setItem(EDITING_KEY, "1");
    setEditing(true);
  }, [pathname, router]);

  /** Save everything, translate and refresh the public site; editing stays on. */
  const save = useCallback(async () => {
    setFinishing(true);
    try {
      await Promise.all([...savers.current.values()].map((flush) => flush()));
    } catch {
      setFinishing(false);
      return; // something did not save: the bar shows the warning
    }
    clearTimeout(refreshTimer.current);
    const rows = [...dirty.current.values()];
    dirty.current.clear();
    await (await admin()).revalidate(rows);
    setFinishing(false);
    setJustSaved(true);
    router.refresh();
  }, [router]);

  const signOut = useCallback(async () => {
    await (await admin()).supabase().auth.signOut();
    sessionStorage.removeItem(EDITING_KEY);
    setIsAdmin(false);
    setEditing(false);
    router.refresh();
  }, [router]);

  const value = useMemo(
    () => ({
      isAdmin,
      editing,
      finishing,
      justSaved,
      saveState,
      startEditing,
      save,
      signOut,
      markDirty,
      scheduleRefresh,
      registerSaver,
      reportState,
    }),
    [isAdmin, editing, finishing, justSaved, saveState, startEditing, save, signOut, markDirty, scheduleRefresh, registerSaver, reportState],
  );

  return <EditContext.Provider value={value}>{children}</EditContext.Provider>;
}

/**
 * Save a value automatically shortly after it stops changing.
 * Unsaved changes are written when editing ends or the field disappears.
 */
export function useAutosave<T>(value: T, save: (v: T) => Promise<void>, delay = 1000) {
  const { registerSaver, reportState, scheduleRefresh } = useEdit();
  const key = useId();
  const saveRef = useRef(save);
  const pending = useRef<{ value: T } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastValue = useRef(value);
  const flushRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    saveRef.current = save;
  });

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    reportState(key, "saving");
    try {
      await saveRef.current(p.value);
      reportState(key, pending.current ? "pending" : "saved");
      scheduleRefresh();
    } catch (e) {
      console.error(e);
      pending.current ??= p;
      reportState(key, "error");
      timer.current = setTimeout(() => void flushRef.current().catch(() => {}), 5000); // retry
      throw e;
    }
  }, [key, reportState, scheduleRefresh]);
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  useEffect(() => {
    if (Object.is(value, lastValue.current)) return; // unchanged (also on first render)
    lastValue.current = value;
    pending.current = { value };
    reportState(key, "pending");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush().catch(() => {}), delay);
  }, [value, delay, key, flush, reportState]);

  useEffect(() => {
    const unregister = registerSaver(key, flush);
    return () => {
      unregister();
      void flush().catch(() => {});
      reportState(key, null);
    };
  }, [key, flush, registerSaver, reportState]);
}
