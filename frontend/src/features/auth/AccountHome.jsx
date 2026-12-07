import { useEffect } from "react";
import { Link, useOutletContext } from "react-router";
import Notice from "../../components/Notice.jsx";
import { useAuth } from "./useAuth.js";

export default function AccountHome() {
  const { user } = useAuth();
  const admin = user.role === "admin";
  const adminNotice = useOutletContext()?.homeNotice;

  useEffect(() => {
    document.title = `OpenGrocery | ${admin ? "Administrator home" : "Customer home"}`;
  }, [admin]);

  return (
    <section className="account-page account-home">
      <h2 tabIndex={-1}>Welcome, {user.name}</h2>
      {admin && <p>Administrator</p>}
      {admin && <Notice notice={adminNotice} />}
      <ul className="home-actions">
        {admin ? (
          <>
            <li><Link to="/admin/reports"><strong>View administrator reports</strong><span>Review store coverage and current prices.</span></Link></li>
            <li><Link to="/admin/prices"><strong>Prices</strong><span>Record and inspect price observations.</span></Link></li>
            <li><Link to="/admin/products"><strong>Manage products</strong><span>Add packages and correct catalog details.</span></Link></li>
            <li><Link to="/admin/stores"><strong>Manage stores</strong><span>Add branches and correct store details.</span></Link></li>
          </>
        ) : (
          <>
            <li><Link to="/products"><strong>Browse and compare products</strong><span>Find the latest prices at individual stores.</span></Link></li>
            <li><Link to="/stores"><strong>Look up stores</strong><span>Find stores by retailer or location.</span></Link></li>
            <li><Link to="/lists"><strong>Manage shopping lists</strong><span>Compare the total cost of an entire list.</span></Link></li>
          </>
        )}
      </ul>
    </section>
  );
}
