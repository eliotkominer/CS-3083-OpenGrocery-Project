// State rules for customer Home's "last failed action" notice. Each signed-in
// session has its own scope: a report made with an earlier session's scope
// leaves the current state unchanged.

export function sessionState(customerId) {
  return { customerId, scope: Symbol("customer session"), lastError: null };
}

export function withFailure(state, scope, text) {
  return state.scope === scope
    ? { ...state, lastError: { kind: "error", text: `Your last action failed: ${text}` } }
    : state;
}

export function withSuccess(state, scope) {
  return state.scope === scope && state.lastError ? { ...state, lastError: null } : state;
}
