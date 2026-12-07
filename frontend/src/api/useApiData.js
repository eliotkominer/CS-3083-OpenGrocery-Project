import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../features/auth/useAuth.js";

// Loads JSON from a GET route. Give the calling component a `key` tied to
// the path when it should reset to "loading" on navigation. `setData` lets a
// page apply the result of a successful change without reloading.
//
// Only the newest request updates the data or the refresh error. Refreshing
// keeps the last successful data visible.
export default function useApiData(path) {
  const { request } = useAuth();
  const [state, setState] = useState({ status: "loading", data: null, error: null, refreshError: null });
  const latestRequest = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const requestNumber = ++latestRequest.current;
    const isCurrent = () => !controller.signal.aborted && requestNumber === latestRequest.current;

    request(path, { signal: controller.signal })
      .then((data) => {
        if (isCurrent()) setState({ status: "ready", data, error: null, refreshError: null });
      })
      .catch((error) => {
        if (isCurrent()) setState({ status: "error", data: null, error, refreshError: null });
      });

    return () => {
      latestRequest.current += 1;
      controller.abort();
    };
  }, [path, request]);

  const reload = useCallback(async () => {
    const requestNumber = ++latestRequest.current;
    try {
      const data = await request(path, { cache: "no-store" });
      if (requestNumber === latestRequest.current) {
        setState({ status: "ready", data, error: null, refreshError: null });
      }
    } catch (error) {
      if (requestNumber === latestRequest.current) {
        setState((current) => current.status === "ready"
          ? { ...current, refreshError: error }
          : { status: "error", data: null, error, refreshError: null });
      }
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
