import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../features/auth/useAuth.js";

// Loads JSON from a GET route. Give the calling component a `key` tied to
// the path when it should reset to "loading" on navigation. `setData` lets a
// page apply the result of a successful change without reloading.
//
// `reload` fetches the path again while the current data stays on screen.
// Every load is numbered, and only the newest may update the state, so a
// slow older response can never overwrite newer data. `reload` resolves to
// false only when its own request failed; a reload overtaken by a newer one
// resolves to true and leaves the outcome to the newer request.
export default function useApiData(path) {
  const { request } = useAuth();
  const [state, setState] = useState({ status: "loading", data: null, error: null });
  const latestRequest = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const requestNumber = ++latestRequest.current;
    const isCurrent = () => !controller.signal.aborted && requestNumber === latestRequest.current;

    request(path, { signal: controller.signal })
      .then((data) => {
        if (isCurrent()) setState({ status: "ready", data, error: null });
      })
      .catch((error) => {
        if (isCurrent()) setState({ status: "error", data: null, error });
      });

    return () => controller.abort();
  }, [path, request]);

  const reload = useCallback(async () => {
    const requestNumber = ++latestRequest.current;
    try {
      const data = await request(path, { cache: "no-store" });
      if (requestNumber === latestRequest.current) {
        setState({ status: "ready", data, error: null });
      }
      return true;
    } catch {
      return requestNumber !== latestRequest.current;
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
