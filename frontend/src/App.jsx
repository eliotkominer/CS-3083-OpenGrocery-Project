import { useId, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import AppRoutes from "./AppRoutes.jsx";
import Notice from "./components/Notice.jsx";
import { homePath } from "./features/auth/authRules.js";
import { useAuth } from "./features/auth/useAuth.js";
import "./App.css";

function MainNavigation({ status, user, pending, signOut, workspace }) {
  const menuId = useId();
  const toggle = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const destinations = workspace ? [
    { to: "/admin", label: "Home", end: true },
    { to: "/admin/prices", label: "Prices" },
    { to: "/admin/products", label: "Manage products" },
    { to: "/admin/stores", label: "Manage stores" },
    { to: "/admin/reports", label: "Reports" },
    { to: "/products", label: "Browse groceries" },
  ] : [
    ...(user?.role === "customer" ? [{ to: homePath(user.role), label: "Home", end: true }] : []),
    { to: "/products", label: "Products" },
    { to: "/stores", label: "Stores" },
    ...(user?.role === "customer" ? [{ to: "/lists", label: "Shopping lists" }] : []),
    ...(user?.role === "admin" ? [{ to: "/admin", label: "Admin workspace" }] : []),
  ];

  function close() {
    setExpanded(false);
  }

  function onKeyDown(event) {
    if (event.key !== "Escape" || !expanded || !toggle.current.getClientRects().length) return;
    event.preventDefault();
    close();
    toggle.current.focus();
  }

  return (
    <nav aria-label="Main" className="site-nav" onKeyDown={onKeyDown}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) close(); }}>
      <button className="site-menu-toggle" type="button" ref={toggle}
        aria-controls={menuId} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {workspace ? "Sections" : "Menu"}
      </button>
      <div id={menuId} className={expanded ? "site-nav-content is-expanded" : "site-nav-content"}>
        <ul className="site-nav-links">
          {destinations.map(({ to, label, end }) => (
            <li key={to}><NavLink to={to} end={end} onClick={close}>{label}</NavLink></li>
          ))}
        </ul>
        <div className="site-account">
          {user ? (
            <>
              <span className="nav-identity">{user.name}</span>
              <button type="button" onClick={signOut} disabled={Boolean(pending)}>
                {pending === "logout" ? "Logging out…" : "Log out"}
              </button>
            </>
          ) : status === "ready" ? (
            <>
              <NavLink to="/login" onClick={close}>Log in</NavLink>
              <NavLink className="button button-primary" to="/register" onClick={close}>Register</NavLink>
            </>
          ) : status === "unavailable" && <NavLink to="/login" onClick={close}>Account</NavLink>}
        </div>
      </div>
    </nav>
  );
}

function App() {
  const { status, user, logout, pending } = useAuth();
  const [logoutError, setLogoutError] = useState(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const workspace = user?.role === "admin" && /^\/admin(?:\/|$)/.test(pathname);

  async function signOut() {
    setLogoutError(null);
    try {
      if (await logout()) {
        navigate("/products", { replace: true });
      }
    } catch (error) {
      setLogoutError({ userId: user.user_id, kind: "error", text: error.message });
    }
  }

  const showLogoutError = logoutError &&
    (logoutError.userId === user?.user_id || status === "unavailable");

  return (
    <div className={workspace ? "workspace-layout" : undefined}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className={workspace ? "site-header workspace-header" : "site-header"}>
        <div className="site-header-inner">
          <div className={workspace ? "workspace-wordmark" : undefined}>
            <Link className="wordmark" to={workspace ? "/admin" : "/products"}>Open<span>Grocery</span></Link>
            {workspace && <p className="workspace-label">Administrator</p>}
          </div>
          <MainNavigation key={pathname} status={status} user={user} pending={pending} signOut={signOut} workspace={workspace} />
        </div>
      </header>
      <main id="main-content" className="app-main" tabIndex={-1}>
        <div className="app-notice"><Notice notice={showLogoutError ? logoutError : null} /></div>
        <AppRoutes />
      </main>
    </div>
  );
}

export default App;
