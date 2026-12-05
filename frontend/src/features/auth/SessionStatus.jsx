import { useEffect } from "react";
import LoadError from "../../components/LoadError.jsx";
import { useAuth } from "./useAuth.js";

export default function SessionStatus() {
  const { status, revalidate } = useAuth();

  useEffect(() => {
    document.title = "OpenGrocery | Session";
  }, []);

  return (
    <section className="account-page">
      <h2 tabIndex={-1}>Your session</h2>
      {status === "loading" ? (
        <p role="status">Checking your session…</p>
      ) : (
        <>
          <LoadError fallback="Could not check your session. Check your connection and try again." />
          <button className="account-button" type="button" onClick={revalidate}>Retry session check</button>
        </>
      )}
    </section>
  );
}
