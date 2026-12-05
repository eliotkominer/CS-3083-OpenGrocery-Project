import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, apiRequest, CSRF_INVALID, setCsrfToken } from "../../api/client.js";
import { AuthContext } from "./useAuth.js";

const loading = { status: "loading", user: null, expired: false };
const unavailable = { status: "unavailable", user: null, expired: false };

function ready(user, csrfToken = null, expired = false) {
  return { status: "ready", user, expired, csrfToken };
}

async function readSession(signal) {
  try {
    const result = await apiRequest("/api/auth/me", { signal, cache: "no-store" });
    return result?.user && result.csrfToken ? ready(result.user, result.csrfToken) : unavailable;
  } catch (error) {
    return error instanceof ApiError && error.status === 401 ? ready(null) : unavailable;
  }
}

export default function AuthProvider({ children }) {
  const [session, setSession] = useState(loading);
  const [pending, setPending] = useState(null);
  const current = useRef(loading);
  const version = useRef(0);
  const active = useRef(false);
  const channel = useRef(null);
  const synchronize = useRef(null);
  const syncAfterAction = useRef(false);

  const publish = useCallback(({ csrfToken, ...next }) => {
    setCsrfToken(csrfToken);
    const previous = current.current;
    if (previous.status !== next.status || previous.user?.user_id !== next.user?.user_id ||
        previous.user?.role !== next.user?.role) {
      version.current += 1;
    }
    current.current = next;
    setSession(next);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const changes = typeof BroadcastChannel === "function" ? new BroadcastChannel("opengrocery-session") : null;

    function sync() {
      if (active.current) {
        syncAfterAction.current = true;
        return;
      }
      if (current.current.status !== "loading") publish(loading);

      const checked = ++version.current;
      readSession(controller.signal).then((next) => {
        if (!controller.signal.aborted && version.current === checked) publish(next);
      });
    }

    function restore(event) {
      if (event.persisted) sync();
    }

    channel.current = changes;
    synchronize.current = sync;
    changes?.addEventListener("message", sync);
    window.addEventListener("pageshow", restore);
    sync();

    return () => {
      controller.abort();
      changes?.close();
      window.removeEventListener("pageshow", restore);
      channel.current = null;
      synchronize.current = null;
    };
  }, [publish]);

  async function run(action, body) {
    if (active.current || current.current.status === "loading") return false;

    active.current = true;
    setPending(action);
    try {
      if (action === "check") {
        publish(loading);
        publish(await readSession());
        return true;
      }

      const signingOut = action === "logout";
      try {
        const result = await apiRequest(`/api/auth/${action}`, {
          method: "POST",
          body: signingOut ? {} : body,
        });
        if (action === "register" && result?.signInRequired === true) {
          publish(ready(null));
          channel.current?.postMessage("changed");
          return result;
        }
        if (!signingOut && (!result?.user || !result.csrfToken)) throw new Error("Missing sign-in result");
        publish(signingOut ? ready(null) : ready(result.user, result.csrfToken));
      } catch (error) {
        if (error instanceof ApiError && error.code === CSRF_INVALID) {
          publish(await readSession());
          throw error;
        }
        if (signingOut && error instanceof ApiError && error.status === 401) {
          publish(ready(null, null, true));
        }
        if (error instanceof ApiError && error.status < 502) throw error;

        const confirmed = await readSession();
        publish(confirmed);
        if (confirmed.status !== "ready" || Boolean(confirmed.user) === signingOut) {
          throw new Error(signingOut
            ? "Could not confirm that you logged out. Please try again."
            : "Could not confirm that you signed in. Please try again.", { cause: error });
        }
      }
      channel.current?.postMessage("changed");
      return true;
    } finally {
      active.current = false;
      setPending(null);
      if (syncAfterAction.current) {
        syncAfterAction.current = false;
        synchronize.current?.();
      }
    }
  }

  const request = useCallback(async (path, options) => {
    if (!/^\/api\/(?:lists|admin)(?:\/|\?|$)/.test(path)) {
      return apiRequest(path, options);
    }

    const started = version.current;
    try {
      const data = await apiRequest(path, { ...options, cache: "no-store" });
      if (started !== version.current) throw new DOMException("The account changed", "AbortError");
      return data;
    } catch (error) {
      if (started !== version.current) throw new DOMException("The account changed", "AbortError");
      if (error instanceof ApiError && error.status === 401 && current.current.user &&
          !active.current && !options?.signal?.aborted) {
        publish(ready(null, null, true));
      } else if (error instanceof ApiError && error.code === CSRF_INVALID &&
          !active.current && !options?.signal?.aborted) {
        const next = await readSession(options?.signal);
        if (started === version.current && !active.current && !options?.signal?.aborted) {
          publish(next.status === "ready" && !next.user ? ready(null, null, true) : next);
        }
      }
      throw error;
    }
  }, [publish]);

  return (
    <AuthContext value={{
      ...session,
      pending,
      request,
      register: (body) => run("register", body),
      login: (body) => run("login", body),
      logout: () => run("logout"),
      revalidate: () => run("check"),
    }}>
      {children}
    </AuthContext>
  );
}
