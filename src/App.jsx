import AdminPage from "./pages/AdminPage";
import LibraryPage from "./pages/LibraryPage";
import PortfolioPage from "./pages/PortfolioPage";

export default function App() {
  const [, section = "", slug = ""] = window.location.pathname.replace(/\/+$/, "").split("/");
  if (section === "admin") return <AdminPage />;
  if (section === "unduhan" || section === "artikel") return <LibraryPage path={section} slug={slug} />;
  return <PortfolioPage />;
}
