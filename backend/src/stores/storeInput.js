import {
  parseCoordinate,
  parseId,
  parseOptionalText,
  parseRequiredText,
  parseStateCode,
  parseZipCode,
} from "../validation.js";

// Checks the body of a store add or edit. Every editable field is required
// in the request; branch name and coordinates may be blank.
// Returns { store } with the cleaned values, or { error } with a message.

const MAX_TEXT_LENGTH = 100;
const LATITUDE_LIMIT = 90;
const LONGITUDE_LIMIT = 180;

function isBlank(value) {
  return value === undefined || value === null || value === "";
}

function parseCoordinates(latitude, longitude) {
  if (isBlank(latitude) && isBlank(longitude)) {
    return { latitude: null, longitude: null };
  }

  const coordinates = {
    latitude: parseCoordinate(latitude, LATITUDE_LIMIT),
    longitude: parseCoordinate(longitude, LONGITUDE_LIMIT),
  };

  return coordinates.latitude === null || coordinates.longitude === null ? null : coordinates;
}

export default function parseStoreInput(body) {
  const input = body ?? {};
  const store = {
    retailerId: parseId(input.retailer_id),
    branchName: parseOptionalText(input.branch_name, MAX_TEXT_LENGTH),
    street: parseRequiredText(input.street, MAX_TEXT_LENGTH),
    city: parseRequiredText(input.city, MAX_TEXT_LENGTH),
    state: parseStateCode(input.state),
    zipCode: parseZipCode(input.zip_code),
  };

  if (store.retailerId === null) return { error: "Choose a retailer" };
  if (store.branchName === undefined) {
    return { error: `Branch name must be at most ${MAX_TEXT_LENGTH} characters` };
  }
  if (store.street === null) {
    return { error: `Street is required and must be at most ${MAX_TEXT_LENGTH} characters` };
  }
  if (store.city === null) {
    return { error: `City is required and must be at most ${MAX_TEXT_LENGTH} characters` };
  }
  if (store.state === null) return { error: "State must be a two-letter code, such as NY" };
  if (store.zipCode === null) {
    return { error: "ZIP code must be five digits, optionally followed by -1234" };
  }

  const coordinates = parseCoordinates(input.latitude, input.longitude);
  if (coordinates === null) {
    return {
      error: "Give both coordinates or neither: latitude from -90 to 90 and "
        + "longitude from -180 to 180, with up to 6 decimal places",
    };
  }

  return { store: { ...store, ...coordinates } };
}
