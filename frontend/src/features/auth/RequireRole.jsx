import { useEffect } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router";
import { homePath } from "./authRules.js";
import SessionStatus from "./SessionStatus.jsx";
import { useAuth } from "./useAuth.js";

function AccessDenied({ role }) {
  useEffect(() => {
    document.title = "OpenGrocery | Access denied";
  }, []);

  return (
    <section className="account-page">
      <h2 tabIndex={-1}>Access denied</h2>
      <p>Your account does not have access to this page.</p>
      <Link to={homePath(role)}>Back to home</Link>
    </section>
  );
}

export default function RequireRole({ role }) {
  const { status, user } = useAuth();
  const { pathname, search, hash } = useLocation();

  if (status !== "ready") return <SessionStatus />;
  if (!user) return <Navigate to="/login" state={{ from: pathname + search + hash }} replace />;
  if (user.role !== role) return <AccessDenied role={user.role} />;

  return <Outlet key={`${user.user_id}:${user.role}`} />;
}
