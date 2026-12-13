import AdminPage from "./pages/AdminPage";
import PortfolioPage from "./pages/PortfolioPage";

export default function App() {
  const isAdminRoute = window.location.pathname.replace(/\/+$/, "") === "/admin";
  return isAdminRoute ? <AdminPage /> : <PortfolioPage />;
}
