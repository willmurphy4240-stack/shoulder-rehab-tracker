import { createClient, type Session } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";
import { SUPABASE_KEY, SUPABASE_URL } from "./cloud-config";
import { db } from "./db";
import type { Snapshot } from "./snapshot";
import { NeedsUpdate, SyncDB, syncOnce, watch, type Remote } from "./sync";

export interface CloudState {
  /** off: no project set up. loading: checking for a saved sign-in. */
  status: "off" | "loading" | "signedOut" | "saving" | "saved" | "offline" | "error" | "update";
  email?: string;
  savedAt?: number;
  /** Goes up when another device's changes arrive, so open pages reload them */
  arrivals: number;
}

const client = SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { detectSessionInUrl: false } }) : null;
const TABLE = "tracker_versions";

let state: CloudState = { status: client ? "loading" : "off", arrivals: 0 };
const listeners = new Set<() => void>();
function set(patch: Partial<CloudState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}
export const useCloud = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );

const remote: Remote = {
  async latestRev() {
    const { data, error } = await client!.from(TABLE).select("rev").order("rev", { ascending: false }).limit(1);
    if (error) throw error;
    return data[0]?.rev ?? 0;
  },
  async read(rev) {
    const { data, error } = await client!.from(TABLE).select("data").eq("rev", rev).single();
    if (error) throw error;
    return data.data as Snapshot;
  },
  async push(rev, data) {
    const { error } = await client!.from(TABLE).insert({ rev, data });
    if (error && error.code !== "23505") throw error;
    return !error;
  },
};

let syncState: SyncDB | undefined;
let user: Session["user"] | null = null;
let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Syncs now, or right after the sync already running. */
export function syncNow(): Promise<void> {
  clearTimeout(timer);
  if (!client || !user) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      const id: string | undefined = user?.id;
      if (!id) return;
      set({ status: "saving" });
      try {
        const changed = await syncOnce(db, (syncState ??= new SyncDB()), id, remote);
        if (user?.id === id) set({ status: "saved", savedAt: Date.now(), arrivals: state.arrivals + (changed ? 1 : 0) });
      } catch (e) {
        if (user?.id !== id) return;
        set({ status: e instanceof NeedsUpdate ? "update" : navigator.onLine ? "error" : "offline" });
        // Everything is still on the device; try again shortly.
        timer = setTimeout(syncNow, 60_000);
        return;
      }
    } while (again);
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Starts background saving. Called once when the app opens. */
export function startCloud() {
  if (!client) return;
  client.auth.onAuthStateChange((_event, session) => {
    const before = user?.id;
    user = session?.user ?? null;
    if (!user) return set({ status: "signedOut", email: undefined, savedAt: undefined });
    set({ email: user.email });
    // Leave this callback first: the client holds a lock while it runs.
    if (user.id !== before) setTimeout(syncNow, 0);
  });
  watch(db, () => {
    clearTimeout(timer);
    timer = setTimeout(syncNow, 1500);
  });
  document.addEventListener("visibilitychange", () => void syncNow());
  window.addEventListener("online", () => void syncNow());
}

export async function signIn(email: string, password: string): Promise<string | null> {
  const { error } = await client!.auth.signInWithPassword({ email, password });
  if (!error) return null;
  if (error.code === "email_not_confirmed") return "Open the confirmation email first, then sign in here.";
  if (error.code === "invalid_credentials") return "That email and password don't match an account.";
  return navigator.onLine ? error.message : "You're offline.";
}

/** Returns a message to show, or null once signed in. */
export async function signUp(email: string, password: string): Promise<string | null> {
  const { data, error } = await client!.auth.signUp({ email, password });
  if (error) return navigator.onLine ? error.message : "You're offline.";
  return data.session ? null : "Check your email and tap the link. The page it opens may not load, and that's fine. Then come back here and sign in.";
}

export type PasswordResult = { status: "changed" } | { status: "code" | "failed"; message: string };

/** Sets a new password from a signed-in device, without the old one. The server may first want a code it emails. */
export async function changePassword(password: string, code?: string): Promise<PasswordResult> {
  const { error } = await client!.auth.updateUser({ password, ...(code ? { nonce: code } : {}) });
  if (!error) return { status: "changed" };
  if (error.code === "reauthentication_needed") {
    const sent = await client!.auth.reauthenticate();
    if (!sent.error) return { status: "code", message: "We emailed you a code. Enter it below to finish." };
    return { status: "failed", message: sent.error.message };
  }
  if (error.code === "reauthentication_not_valid") return { status: "code", message: "That code didn't work. Check the newest email and try again." };
  if (error.code === "same_password") return { status: "failed", message: "That's already your password, so you can sign in with it." };
  return { status: "failed", message: navigator.onLine ? error.message : "You're offline." };
}

/** Signs out on this device only. The data stays here and in the cloud. */
export async function signOut() {
  await client!.auth.signOut({ scope: "local" });
}
