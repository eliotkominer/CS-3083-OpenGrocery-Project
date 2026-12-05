// Small wrapper around fetch for the Express API. Errors follow the shared
// contract: a non-2xx response carries { "error": "message" }.

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const ANONYMOUS_AUTH_PATHS = new Set(["/api/auth/login", "/api/auth/register"]);
export const CSRF_INVALID = "CSRF_INVALID";
let csrfToken = null;
let tokenVersion = 0;

export function setCsrfToken(token = null) {
  csrfToken = token;
  tokenVersion += 1;
}

export class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest(path, { method = "GET", body, signal, cache } = {}) {
  const headers = {};
  const options = { method, signal, cache, headers };

  if (!SAFE_METHODS.has(method.toUpperCase())) {
    if (!csrfToken && ANONYMOUS_AUTH_PATHS.has(path)) {
      const version = tokenVersion;
      const bootstrap = await apiRequest("/api/auth/csrf", { cache: "no-store", signal });
      if (version !== tokenVersion || bootstrap?.authenticated || !bootstrap?.csrfToken) {
        throw new ApiError(403, "Your session changed. Please try again.", CSRF_INVALID);
      }
      setCsrfToken(bootstrap.csrfToken);
    }
    if (csrfToken) headers["X-CSRF-Token"] = csrfToken;
  }

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  const response = await fetch(path, options);

  if (response.status === 204) {
    return null;
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    // Leave data as null; a non-JSON error still gets a generic message below.
  }

  if (!response.ok) {
    throw new ApiError(response.status, data?.error ?? `Request failed (${response.status})`, data?.code);
  }

  return data;
}
