import { useEffect, useId, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import Notice from "../../components/Notice.jsx";
import { homePath, loginDestination, registrationPasswordError } from "./authRules.js";
import SessionStatus from "./SessionStatus.jsx";
import { useAuth } from "./useAuth.js";

export default function AuthPage({ mode }) {
  const { status, user, expired, pending, register, login } = useAuth();
  const { state } = useLocation();
  const navigate = useNavigate();
  const id = useId();
  const [visible, setVisible] = useState(false);
  const [notice, setNotice] = useState(null);
  const [passwordError, setPasswordError] = useState("");
  const signingUp = mode === "register";
  const heading = signingUp ? "Create an account" : "Log in";
  const passwordHint = `${id}-password-hint`;
  const passwordErrorId = `${id}-password-error`;

  useEffect(() => {
    if (status === "ready" && !user) document.title = `OpenGrocery | ${heading}`;
  }, [heading, status, user]);

  if (status !== "ready") return <SessionStatus />;
  if (user) {
    return <Navigate to={signingUp ? homePath(user.role) : loginDestination(user.role, state?.from)} replace />;
  }

  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    setNotice(null);
    const form = event.currentTarget;
    const values = new FormData(form);
    const email = values.get("email");
    const password = values.get("password");

    if (signingUp) {
      const error = registrationPasswordError(password);
      setPasswordError(error);
      if (error) {
        form.elements.namedItem("password").focus();
        return;
      }
    }

    try {
      if (signingUp) {
        const result = await register({ name: values.get("name"), email, password });
        if (result?.signInRequired) navigate("/login", { replace: true, state: { registrationCreated: true } });
      } else {
        await login({ email, password });
      }
    } catch (error) {
      setNotice({ kind: "error", text: error.message });
    }
  }

  const descriptions = signingUp
    ? [passwordHint, passwordError && passwordErrorId].filter(Boolean).join(" ")
    : undefined;

  return (
    <section className="account-page auth-page" aria-labelledby={`${id}-heading`}>
      <h1 id={`${id}-heading`} tabIndex={-1}>{heading}</h1>
      {expired && <p role="status" className="notice notice-error">Your session expired. Log in to continue.</p>}
      <p className="page-intro">{signingUp ? "Save shopping lists and compare complete baskets." : "Access your OpenGrocery account."}</p>
      <Notice notice={notice ?? (!signingUp && state?.registrationCreated
        ? { kind: "success", text: "Your account was created. Log in to continue." }
        : null)} />
      <form className="auth-form" onSubmit={submit} aria-busy={Boolean(pending)}>
        <fieldset disabled={Boolean(pending)}>
          {signingUp && (
            <div className="auth-field">
              <label htmlFor={`${id}-name`}>Name</label>
              <input id={`${id}-name`} name="name" autoComplete="name" maxLength={100} required />
            </div>
          )}
          <div className="auth-field">
            <label htmlFor={`${id}-email`}>Email</label>
            <input id={`${id}-email`} name="email" type="email" autoComplete="username" maxLength={150}
              autoCapitalize="none" spellCheck={false} required />
          </div>
          <div className="auth-field">
            <label htmlFor={`${id}-password`}>Password</label>
            {signingUp && <p id={passwordHint} className="auth-hint">Use at least 15 characters and at most 72 UTF-8 bytes. Spaces count.</p>}
            <div className="password-field">
              <input id={`${id}-password`} name="password" type={visible ? "text" : "password"}
                autoComplete={signingUp ? "new-password" : "current-password"} required
                aria-describedby={descriptions} aria-invalid={passwordError ? true : undefined}
                onInput={() => setPasswordError("")} />
              <button type="button" className="account-button" onClick={() => setVisible(!visible)}>
                {visible ? "Hide password" : "Show password"}
              </button>
            </div>
            {passwordError && <p role="alert" id={passwordErrorId} className="notice notice-error">{passwordError}</p>}
          </div>
          <button type="submit" className="account-button account-primary">
            {pending ? (signingUp ? "Creating account…" : "Logging in…") : heading}
          </button>
        </fieldset>
      </form>
      <p className="auth-switch">
        {signingUp ? <>Already have an account? <Link to="/login">Log in</Link></>
          : <>Need an account? <Link to="/register">Register</Link></>}
      </p>
    </section>
  );
}
