import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../features/auth/useAuth.js";

// Loads JSON from a GET route. Give the calling component a `key` tied to
// the path when it should reset to "loading" on navigation. `setData` lets a
// page apply the result of a successful change without reloading. `reload`
// fetches the path again while the current data stays on screen; it resolves
// to true when fresh data arrived.
export default function useApiData(path) {
  const { request } = useAuth();
  const [state, setState] = useState({ status: "loading", data: null, error: null });
  const currentPath = useRef(path);

  useEffect(() => {
    const controller = new AbortController();
    currentPath.current = path;

    request(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setState({ status: "ready", data, error: null });
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setState({ status: "error", data: null, error });
        }
      });

    return () => controller.abort();
  }, [path, request]);

  const reload = useCallback(async () => {
    try {
      const data = await request(path, { cache: "no-store" });
      if (currentPath.current !== path) return false;
      setState({ status: "ready", data, error: null });
      return true;
    } catch {
      return false;
    }
  }, [path, request]);

  function setData(update) {
    setState((current) => ({
      ...current,
      data: typeof update === "function" ? update(current.data) : update,
    }));
  }

  return { ...state, setData, reload };
}
