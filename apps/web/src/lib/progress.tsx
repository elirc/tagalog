"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { reduceEvents, type ProgressEvent, type UserProgress } from "@aral/core";
import { api, ApiError, type AuthTokens, type AuthUser } from "./api";

/**
 * Progress store: works logged-out (guest) with everything in localStorage,
 * and logged-in by overlaying the unsynced outbox on the server baseline.
 * The same event-sourced model the mobile app uses with SQLite (OFF-02).
 */

const KEYS = { outbox: "aral.outbox", baseline: "aral.baseline", auth: "aral.auth" };

function load<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function save(key: string, value: unknown) {
  if (value === null) window.localStorage.removeItem(key);
  else window.localStorage.setItem(key, JSON.stringify(value));
}

export function deviceTz(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

interface ProgressContextValue {
  ready: boolean;
  progress: UserProgress;
  user: AuthUser | null;
  addEvents: (events: ProgressEvent[]) => void;
  /** register or login result -> adopt tokens, push outbox, pull baseline */
  adoptAuth: (tokens: AuthTokens) => Promise<void>;
  /** flushes unsynced progress (best-effort), then clears local state */
  logout: () => Promise<void>;
  syncNow: () => Promise<void>;
  /** unsynced events waiting in the outbox (0 when everything is saved) */
  pendingCount: number;
  /** refresh token was rejected: still "logged in" locally but nothing syncs */
  needsRelogin: boolean;
}

const ProgressContext = createContext<ProgressContextValue | null>(null);

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [outbox, setOutbox] = useState<ProgressEvent[]>([]);
  const [baseline, setBaseline] = useState<UserProgress | null>(null);
  const [auth, setAuth] = useState<AuthTokens | null>(null);
  const [needsRelogin, setNeedsRelogin] = useState(false);
  const [tick, setTick] = useState(0); // re-derive hearts as time passes

  useEffect(() => {
    setOutbox(load<ProgressEvent[]>(KEYS.outbox) ?? []);
    setBaseline(load<UserProgress>(KEYS.baseline));
    setAuth(load<AuthTokens>(KEYS.auth));
    setReady(true);
    const t = setInterval(() => setTick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  const progress = useMemo(
    () => reduceEvents(outbox, deviceTz(), Date.now(), baseline ?? undefined),
    [outbox, baseline, tick],
  );

  const addEvents = useCallback((events: ProgressEvent[]) => {
    setOutbox((prev) => {
      const next = [...prev, ...events];
      save(KEYS.outbox, next);
      return next;
    });
  }, []);

  const syncWith = useCallback(async (tokens: AuthTokens, events: ProgressEvent[]) => {
    // the server caps batches at 500; leftovers flush on the next debounce
    const batch = events.slice(0, 500);
    const push = async (t: AuthTokens) => {
      const { progress: serverProgress } = await api.sync(t.accessToken, batch);
      setBaseline(serverProgress);
      save(KEYS.baseline, serverProgress);
      // a 200 resolves every sent event (accepted or rejected) — remove only
      // those ids, never events appended while this request was in flight
      const sent = new Set(batch.map((e) => e.id));
      setOutbox((prev) => {
        const next = prev.filter((e) => !sent.has(e.id));
        save(KEYS.outbox, next);
        return next;
      });
    };
    try {
      await push(tokens);
      setNeedsRelogin(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        // access token expired: rotate via refresh token, retry once
        let fresh: AuthTokens;
        try {
          fresh = await api.refresh(tokens.refreshToken);
        } catch (refreshErr) {
          // dead refresh token: the user looks logged in but nothing will
          // ever sync — surface it instead of failing silently forever
          if (refreshErr instanceof ApiError && refreshErr.status === 401) setNeedsRelogin(true);
          throw refreshErr;
        }
        setAuth(fresh);
        save(KEYS.auth, fresh);
        await push(fresh);
        setNeedsRelogin(false);
      } else {
        throw err; // offline or server down — outbox stays, retried next time
      }
    }
  }, []);

  const syncNow = useCallback(async () => {
    if (!auth) return;
    await syncWith(auth, outbox).catch(() => {});
  }, [auth, outbox, syncWith]);

  const adoptAuth = useCallback(
    async (tokens: AuthTokens) => {
      setAuth(tokens);
      setNeedsRelogin(false);
      save(KEYS.auth, tokens);
      // push guest progress made before signup, then adopt server truth
      await syncWith(tokens, outbox).catch(() => {});
    },
    [outbox, syncWith],
  );

  const logout = useCallback(async () => {
    // a logout wipes the local outbox, so push anything still unsynced first —
    // best-effort: offline, the user has chosen to leave and we do not block
    if (auth && outbox.length > 0 && !needsRelogin) {
      await syncWith(auth, outbox).catch(() => {});
    }
    setNeedsRelogin(false);
    setAuth(null);
    setBaseline(null);
    setOutbox([]);
    save(KEYS.auth, null);
    save(KEYS.baseline, null);
    save(KEYS.outbox, []);
  }, [auth, outbox, needsRelogin, syncWith]);

  // background sync: whenever the outbox has items and we're logged in
  useEffect(() => {
    if (!ready || !auth || outbox.length === 0) return;
    const t = setTimeout(() => void syncNow(), 1500);
    return () => clearTimeout(t);
  }, [ready, auth, outbox, syncNow]);

  // keep the server-side tz current: the server buckets streak/xpByDay days
  // with users.tz, clients with the device zone — they must agree (GAM-02)
  useEffect(() => {
    if (!ready || !auth) return;
    const tz = deviceTz();
    if (auth.user.tz === tz) return;
    api
      .updateMe(auth.accessToken, { tz })
      .then(({ user }) => {
        const next = { ...auth, user };
        setAuth(next);
        save(KEYS.auth, next);
      })
      .catch(() => {}); // best-effort; retried after the next token refresh
  }, [ready, auth]);

  const value = useMemo(
    () => ({
      ready,
      progress,
      user: auth?.user ?? null,
      addEvents,
      adoptAuth,
      logout,
      syncNow,
      pendingCount: outbox.length,
      needsRelogin,
    }),
    [ready, progress, auth, addEvents, adoptAuth, logout, syncNow, outbox.length, needsRelogin],
  );

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useProgress(): ProgressContextValue {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error("useProgress must be used inside ProgressProvider");
  return ctx;
}

export function newEventId(): string {
  // crypto.randomUUID needs a secure context (plain-http LAN hosts lack it);
  // the fallback must still be a well-formed v4 UUID — /sync rejects anything
  // else, and one bad id would poison the outbox
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
        const r = (Math.random() * 16) | 0;
        return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
      });
}
