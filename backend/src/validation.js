// Input parsers shared by the routes. Required parsers return null for invalid input.

const MAX_INTEGER_ID = 2_147_483_647;
const EMAIL_PATTERN = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

export function parseId(value) {
  const text = typeof value === "number" ? String(value) : value;

  if (typeof text !== "string" || !/^\d{1,10}$/.test(text)) {
    return null;
  }

  const id = Number(text);
  return id >= 1 && id <= MAX_INTEGER_ID ? id : null;
}

// Match DECIMAL(10,2) syntax and keep the decimal as text for PostgreSQL.
export function parseNonnegativeDecimal(value) {
  const text = typeof value === "number" ? String(value) : value;

  if (typeof text !== "string") return null;

  const trimmed = text.trim();
  return /^\d{1,8}(\.\d{1,2})?$/.test(trimmed) ? trimmed : null;
}

export function parseQuantity(value) {
  const decimal = parseNonnegativeDecimal(value);
  return Number(decimal) > 0 ? decimal : null;
}

export function parseRequiredText(value, maxLength) {
  if (typeof value !== "string" || value.includes("\0") || !value.isWellFormed()) {
    return null;
  }

  const trimmed = value.trim();
  return hasVisibleText(trimmed) && [...trimmed].length <= maxLength ? trimmed : null;
}

// True when the text shows at least one character: spaces, separators,
// control characters, format characters (such as a zero-width space) and
// other default-ignorable characters (such as a Hangul filler or a
// variation selector) alone do not make a name.
function hasVisibleText(text) {
  return /[^\s\p{Z}\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]/u.test(text);
}

export function parseEmail(value) {
  const email = parseRequiredText(value, 150)?.toLowerCase();
  return email && EMAIL_PATTERN.test(email) ? email : null;
}

// Accepts a calendar date written as YYYY-MM-DD.
export function parseDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
    ? value
    : null;
}

// Like parseRequiredText, but a missing or blank value becomes null.
// Returns undefined when the value is present but invalid.
export function parseOptionalText(value, maxLength) {
  if (value === undefined || value === null || (typeof value === "string" && value.trim() === "")) {
    return null;
  }

  return parseRequiredText(value, maxLength) ?? undefined;
}

// A two-letter US state or territory code, returned in upper case.
export function parseStateCode(value) {
  return typeof value === "string" && /^[A-Za-z]{2}$/.test(value.trim())
    ? value.trim().toUpperCase()
    : null;
}

// A five-digit ZIP code, optionally followed by the four-digit extension.
export function parseZipCode(value) {
  return typeof value === "string" && /^\d{5}(-\d{4})?$/.test(value.trim())
    ? value.trim()
    : null;
}

// Matches DECIMAL(9,6) within [-limit, limit]. Returned as a string so the
// exact decimal reaches PostgreSQL.
export function parseCoordinate(value, limit) {
  const text = typeof value === "number" ? String(value) : value;
  const trimmed = typeof text === "string" ? text.trim() : "";
  return /^-?\d{1,3}(\.\d{1,6})?$/.test(trimmed) && Math.abs(Number(trimmed)) <= limit ? trimmed : null;
}
