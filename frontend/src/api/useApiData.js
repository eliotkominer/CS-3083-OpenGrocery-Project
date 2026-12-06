import { useEffect, useState } from "react";
import { useAuth } from "../features/auth/useAuth.js";

// Loads JSON from a GET route. Give the calling component a `key` tied to
// the path when it should reset to "loading" on navigation. `setData` lets a
// page apply the result of a successful change without reloading.
export default function useApiData(path) {
  const { request } = useAuth();
  const [state, setState] = useState({ status: "loading", data: null, error: null });

  useEffect(() => {
    const controller = new AbortController();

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

  function setData(update) {
    setState((current) => ({
      ...current,
      data: typeof update === "function" ? update(current.data) : update,
    }));
  }

  return { ...state, setData };
}
