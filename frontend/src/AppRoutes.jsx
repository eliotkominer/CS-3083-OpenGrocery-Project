import { useEffect, useRef } from "react";
import { Link, Navigate, Outlet, Route, Routes, useLocation } from "react-router";
import ProductCatalog from "./features/products/ProductCatalog.jsx";
import ProductPriceComparison from "./features/products/ProductPriceComparison.jsx";
import ShoppingLists from "./features/lists/ShoppingLists.jsx";
import ShoppingListDetail from "./features/lists/ShoppingListDetail.jsx";
import ListComparison from "./features/lists/ListComparison.jsx";
import AdminHome from "./features/admin/AdminHome.jsx";
import AdminPrices from "./features/admin/AdminPrices.jsx";
import AdminProducts from "./features/admin/AdminProducts.jsx";
import AdminReports from "./features/admin/AdminReports.jsx";
import { useAdminActionState } from "./features/admin/useAdminActionNotice.js";
import { useCustomerActionState } from "./features/lists/useCustomerActions.js";
import ManageStores from "./features/admin/ManageStores.jsx";
import StoreLookup from "./features/stores/StoreLookup.jsx";
import StoreDetail from "./features/stores/StoreDetail.jsx";
import StorePriceHistory from "./features/stores/StorePriceHistory.jsx";
import AccountHome from "./features/auth/AccountHome.jsx";
import AuthPage from "./features/auth/AuthPage.jsx";
import RequireRole from "./features/auth/RequireRole.jsx";

function PageNotFound() {
  useEffect(() => {
    document.title = "OpenGrocery | Page Not Found";
  }, []);

  return (
    <section>
      <h1 tabIndex={-1}>Page not found</h1>
      <Link to="/products">Back to products</Link>
    </section>
  );
}

export default function AppRoutes() {
  const { pathname } = useLocation();
  const adminActions = useAdminActionState();
  const customerActions = useCustomerActionState();
  const previousPath = useRef(pathname);
  const page = useRef(null);

  useEffect(() => {
    if (previousPath.current !== pathname) {
      previousPath.current = pathname;
      const heading = page.current?.querySelector("h1");
      (heading ?? page.current?.closest("main"))?.focus();
    }
  }, [pathname]);

  return (
    <div ref={page}>
      <Routes>
        <Route path="/" element={<Navigate to="/products" replace />} />
        <Route path="/products" element={<ProductCatalog />} />
        <Route path="/products/:productId" element={<ProductPriceComparison />} />
        <Route path="/stores" element={<StoreLookup />} />
        <Route path="/stores/:storeId" element={<StoreDetail />} />
        <Route path="/stores/:storeId/products/:productId" element={<StorePriceHistory />} />
        <Route path="/register" element={<AuthPage key="register" mode="register" />} />
        <Route path="/login" element={<AuthPage key="login" mode="login" />} />
        <Route element={<RequireRole role="customer" />}>
          <Route element={<Outlet context={customerActions} />}>
            <Route path="/customer" element={<AccountHome />} />
            <Route path="/lists" element={<ShoppingLists />} />
            <Route path="/lists/:listId" element={<ShoppingListDetail />} />
            <Route path="/lists/:listId/compare" element={<ListComparison />} />
          </Route>
        </Route>
        <Route element={<RequireRole role="admin" />}>
          <Route element={<Outlet context={adminActions} />}>
            <Route path="/admin" element={<AdminHome />} />
            <Route path="/admin/reports" element={<AdminReports />} />
            <Route path="/admin/prices" element={<AdminPrices />} />
            <Route path="/admin/products" element={<AdminProducts />} />
            <Route path="/admin/stores" element={<ManageStores />} />
          </Route>
        </Route>
        <Route path="*" element={<PageNotFound />} />
      </Routes>
    </div>
  );
}
