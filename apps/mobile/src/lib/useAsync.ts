import { useEffect, useState } from "react";

export type Async<T> =
  | { status: "loading"; data: null; error: null }
  | { status: "ready"; data: T; error: null }
  | { status: "error"; data: null; error: Error };

const LOADING = { status: "loading", data: null, error: null } as const;

/**
 * Run a promise-returning loader on mount and expose its state.
 *
 * Content loaders memoize their own promises (lib/content.ts), so this is a
 * thin wrapper: no request dedupe or caching lives here. `key` identifies the
 * resource — change it and the loader re-runs; a resolution that arrives for a
 * stale key or after unmount is dropped rather than setting state. Same shape
 * as the web app's lib/useAsync.ts.
 */
export function useAsync<T>(key: string, load: () => Promise<T>): Async<T> {
  const [state, setState] = useState<Async<T>>(LOADING);

  useEffect(() => {
    let live = true;
    setState(LOADING);
    load().then(
      (data) => live && setState({ status: "ready", data, error: null }),
      (error: unknown) =>
        live &&
        setState({
          status: "error",
          data: null,
          error: error instanceof Error ? error : new Error(String(error)),
        }),
    );
    return () => {
      live = false;
    };
    // `load` is recreated every render by callers; `key` is the real identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return state;
}
