import { useState } from "react";
import { useOutletContext } from "react-router";
import { useAuth } from "../auth/useAuth.js";

// Remembers the customer's last failed list action so customer Home can show
// it, as administrator Home does for administrator actions. A later success
// clears it, and it never carries over to a different account.
export function useCustomerActionState() {
  const { user } = useAuth();
  const customerId = user?.role === "customer" ? user.user_id : null;
  const [state, setState] = useState({ customerId, lastError: null });

  if (state.customerId !== customerId) setState({ customerId, lastError: null });

  function reportFailure(text) {
    setState({ customerId, lastError: { kind: "error", text: `Your last action failed: ${text}` } });
  }

  function reportSuccess() {
    setState((current) => (current.lastError ? { ...current, lastError: null } : current));
  }

  return { lastError: state.customerId === customerId ? state.lastError : null, reportFailure, reportSuccess };
}

export default function useCustomerActions() {
  return useOutletContext();
}
