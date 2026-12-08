import { useState } from "react";
import { useOutletContext } from "react-router";
import { useAuth } from "../auth/useAuth.js";
import { sessionState, withFailure, withSuccess } from "./customerActionState.js";

// Remembers the customer's last failed list action so customer Home can show
// it, as administrator Home does for administrator actions. A later success
// clears it. Signing out, even back into the same account, starts a new
// session scope, and callbacks from an earlier session are ignored.
export function useCustomerActionState() {
  const { user } = useAuth();
  const customerId = user?.role === "customer" ? user.user_id : null;
  const [state, setState] = useState(() => sessionState(customerId));

  if (state.customerId !== customerId) setState(sessionState(customerId));

  const { scope } = state;

  return {
    lastError: state.customerId === customerId ? state.lastError : null,
    reportFailure: (text) => setState((current) => withFailure(current, scope, text)),
    reportSuccess: () => setState((current) => withSuccess(current, scope)),
  };
}

export default function useCustomerActions() {
  return useOutletContext();
}
