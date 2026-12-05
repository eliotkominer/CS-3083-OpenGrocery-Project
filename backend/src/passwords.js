export const BCRYPT_COST = 12;
export const MAX_PASSWORD_BYTES = 72;

// shortcut: small blocklist for the demo, use a maintained compromised-password list before public deployment.
const COMMON_PASSWORDS = new Set([
  "",
  "111111111111111",
  "123123123123123",
  "123456789012345",
  "1234567890123456",
  "12345678901234567890",
  "1234567890abcdef",
  "correcthorsebatterystaple",
  "iloveyouiloveyou",
  "letmeinletmeinletmein",
  "mysecurepassword",
  "password123456789",
  "passwordpassword",
  "passwordpassword1",
  "qwertyuiopasdfgh",
  "qwertyuiopasdfghjkl",
  "thisisapassword",
]);

export function newPasswordError(password) {
  if (typeof password !== "string" || Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES || [...password].length < 15) {
    return "Use at least 15 characters and at most 72 UTF-8 bytes";
  }
  if (COMMON_PASSWORDS.has(password.trim().toLowerCase())) {
    return "Choose a less common password";
  }
  return null;
}
