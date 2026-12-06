// Input parsers shared by the routes. Each returns the cleaned value, or null
// when the input is invalid, so routes can answer with a 400 response.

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

// PostgreSQL text cannot store NUL characters, so they are rejected here
// rather than failing later as a database error.
export function parseRequiredText(value, maxLength) {
  if (typeof value !== "string" || value.includes("\0")) {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= maxLength ? trimmed : null;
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
