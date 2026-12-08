import { useRef, useState } from "react";
import { useOutletContext } from "react-router";
import { useAuth } from "../auth/useAuth.js";

const emptyAction = { notice: null, saving: false, revision: 0 };

function actionState(adminId) {
  return { adminId, scope: Symbol(), sections: {}, actionError: null, lastSaved: null };
}

export function useAdminActionState() {
  const { user, request } = useAuth();
  const adminId = user?.role === "admin" ? user.user_id : null;
  const [state, setState] = useState(() => actionState(adminId));
  const pending = useRef(new Map());

  if (state.adminId !== adminId) setState(actionState(adminId));

  function update(section, changes, saved = false) {
    setState((current) => {
      if (current.scope !== state.scope) return current;

      const previous = current.sections[section] ?? emptyAction;
      const { notice } = changes;
      let actionError = current.actionError;
      if (notice?.kind === "error") actionError = { ...notice, section };
      if (notice?.kind === "success" && actionError?.section === section) actionError = null;

      return {
        ...current,
        sections: {
          ...current.sections,
          [section]: { ...previous, ...changes, revision: previous.revision + Number(saved) },
        },
        actionError,
        lastSaved: saved ? notice : current.lastSaved,
      };
    });
  }

  async function save(section, path, options, successText) {
    const { scope } = state;
    // Reserve the section before React renders the disabled controls.
    if (adminId === null || pending.current.get(section) === scope) return false;
    pending.current.set(section, scope);
    update(section, { saving: true, notice: null });

    try {
      const result = await request(path, options);
      update(section, { saving: false, notice: { kind: "success", text: successText(result) } }, true);
      return true;
    } catch (error) {
      const notice = error.name === "AbortError" ? null : { kind: "error", text: error.message };
      update(section, { saving: false, notice });
      return false;
    } finally {
      if (pending.current.get(section) === scope) pending.current.delete(section);
    }
  }

  return { sections: state.sections, homeNotice: state.actionError ?? state.lastSaved, update, save };
}

export default function useAdminActionNotice(section) {
  const { sections, update, save } = useOutletContext();

  function report(kind, text) {
    update(section, { notice: { kind, text } });
  }

  function reportInvalid(event) {
    const { target, currentTarget } = event;
    const invalid = Array.from(currentTarget.elements).find((field) => field.willValidate && !field.validity.valid);
    if (target !== invalid) return;
    const label = target.labels[0].textContent.replace(/\s+\*$/, "");
    report("error", `${target.validationMessage} (${label})`);
  }

  return {
    ...(sections[section] ?? emptyAction),
    report,
    reportInvalid,
    save: (path, options, successText) => save(section, path, options, successText),
  };
}
