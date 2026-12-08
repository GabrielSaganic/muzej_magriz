"use client";
// Edit mode for signed-in admins: the public site itself becomes editable.
// Signed in means editing: there is no "signed in, only looking" state.
// Visitors only get this small file; editing code is loaded once an admin signs in.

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
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { DirtyRow } from "@/lib/admin";
import { AUTH_STORAGE_KEY } from "@/lib/shared";

export type SaveState = "saved" | "pending" | "saving" | "error";

type EditContextValue = {
  /** An admin is signed in in this tab, so the site is in edit mode. */
  editing: boolean;
  finishing: boolean;
  justSaved: boolean;
  saveState: SaveState;
  /** Called by the sign-in window: switch the site to edit mode. */
  signedIn: () => void;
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

const REFRESH_DELAY = 4000;

const admin = () => import("@/lib/admin");

// ─── Sign-in state, shared by the whole browser tab ──────────────────────────
// With cacheComponents, Next.js keeps recently visited routes mounted but hidden (React <Activity>),
// and each language has its own copy of the layout and so of <EditProvider>. Keeping the sign-in
// state per provider let a hidden /en copy come back still "signed in" after signing out on /hr,
// so it lives here, once for the tab.

let signedIn = false;
const listeners = new Set<() => void>();

function setSignedIn(next: boolean) {
  signedIn = next;
  listeners.forEach((l) => l());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

let detecting = false;
/**
 * After a reload, pick up a login made earlier in this tab. The login is kept per tab
 * (sessionStorage), so a plain visit never shows the edit bar and never touches Supabase.
 */
function detectSession() {
  if (detecting) return;
  detecting = true;
  localStorage.removeItem(AUTH_STORAGE_KEY); // login saved by older versions of the site
  sessionStorage.removeItem("magriz-editing"); // edit-mode flag of older versions of the site
  if (!sessionStorage.getItem(AUTH_STORAGE_KEY)) return;
  admin()
    .then((m) => m.isAdmin())
    .then((ok) => ok && setSignedIn(true))
    .catch(() => {
      detecting = false; // try again on the next page
    });
}

function useSignedIn(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => signedIn,
    () => false,
  );
}

export function EditProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() ?? "/hr";
  const editing = useSignedIn();
  const [finishing, setFinishing] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  // "✓ Spremljeno" after the Spremi button, until the next change
  const [justSaved, setJustSaved] = useState(false);

  const savers = useRef(new Map<string, () => Promise<void>>());
  const states = useRef(new Map<string, SaveState>());
  const dirty = useRef(new Map<string, DirtyRow>());
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(detectSession, []);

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

  const onSignedIn = useCallback(() => {
    // Editors write in Croatian; switch to the Croatian version of the page.
    const [, lang, ...rest] = pathname.split("/");
    if (lang !== "hr") router.push(`/hr${rest.length ? `/${rest.join("/")}` : ""}`);
    setSignedIn(true);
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
    try {
      await (await admin()).supabase().auth.signOut({ scope: "local" });
    } catch {
      // offline: the login below is removed from this tab anyway
    }
    // signOut keeps the login if the server cannot be reached; leaving edit mode must not depend on that
    sessionStorage.removeItem(AUTH_STORAGE_KEY);
    setSignedIn(false);
    router.refresh();
  }, [router]);

  const value = useMemo(
    () => ({
      editing,
      finishing,
      justSaved,
      saveState,
      signedIn: onSignedIn,
      save,
      signOut,
      markDirty,
      scheduleRefresh,
      registerSaver,
      reportState,
    }),
    [editing, finishing, justSaved, saveState, onSignedIn, save, signOut, markDirty, scheduleRefresh, registerSaver, reportState],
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
