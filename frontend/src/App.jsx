import { useState } from "react";
import { NavLink, useNavigate } from "react-router";
import AppRoutes from "./AppRoutes.jsx";
import Notice from "./components/Notice.jsx";
import { homePath } from "./features/auth/authRules.js";
import { useAuth } from "./features/auth/useAuth.js";
import "./App.css";

function App() {
  const { status, user, logout, pending } = useAuth();
  const [logoutError, setLogoutError] = useState(null);
  const navigate = useNavigate();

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
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header>
        <h1>OpenGrocery</h1>
        <nav aria-label="Main" className="app-nav">
          {user && <NavLink to={homePath(user.role)} end>Home</NavLink>}
          <NavLink to="/products">Products</NavLink>
          <NavLink to="/stores" end>Stores</NavLink>
          {user?.role === "customer" && <NavLink to="/lists">Shopping lists</NavLink>}
          {user?.role === "admin" && (
            <>
              <NavLink to="/admin/reports">Reports</NavLink>
              <NavLink to="/admin/prices">Prices</NavLink>
              <NavLink to="/admin/products">Manage products</NavLink>
              <NavLink to="/admin/stores">Manage stores</NavLink>
            </>
          )}
          {user ? (
            <>
              <span className="nav-identity">{user.name}</span>
              <button className="account-button" type="button" onClick={signOut} disabled={Boolean(pending)}>
                {pending === "logout" ? "Logging out…" : "Log out"}
              </button>
            </>
          ) : status === "ready" ? (
            <>
              <NavLink to="/login">Log in</NavLink>
              <NavLink to="/register">Register</NavLink>
            </>
          ) : status === "unavailable" && <NavLink to="/login">Account</NavLink>}
        </nav>
      </header>
      <main id="main-content" tabIndex={-1}>
        <div className="app-notice"><Notice notice={showLogoutError ? logoutError : null} /></div>
        <AppRoutes />
      </main>
    </>
  );
}

export default App;
