const customerDestination = /^\/(?:customer|lists(?:\/\d+(?:\/compare)?)?)\/?$/i;
const adminDestination = /^\/admin(?:\/(?:reports|prices|products|stores))?\/?$/i;

export function homePath(role) {
  return role === "admin" ? "/admin" : "/customer";
}

export function loginDestination(role, from) {
  const allowed = role === "admin" ? adminDestination : customerDestination;
  return typeof from === "string" && allowed.test(from.split(/[?#]/, 1)[0])
    ? from
    : homePath(role);
}

export function registrationPasswordError(password) {
  if ([...password].length < 15) return "Use at least 15 characters.";
  if (new TextEncoder().encode(password).length > 72) return "Use at most 72 UTF-8 bytes.";
  return "";
}
