import { House, Package, Layers3, Menu } from "lucide-react";
import { useEffect, useState } from "react";
import "./App.css";
import warehouseLogo from "./assets/Logo-Yellow.png";
import Sidebar from "./components/Sidebar/Sidebar";
import MainContent from "./components/MainContent/MainContent";
import { CatalogProvider } from "./data/CatalogContext";
import Login from "./auth/Login";
import { useAuth } from "./auth/AuthContext";
import { DeletionConfirmationProvider } from "./components/common/DeletionConfirmation";
import type { RackLocationFocus } from "./data/rackStorage";

export default function App() {
  const { session } = useAuth();
  const [showLoginIntro, setShowLoginIntro] = useState(false);
  const [introLeaving, setIntroLeaving] = useState(false);
  const [active, setActive] = useState("Home");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [selectedProductCode, setSelectedProductCode] = useState<string | null>(
    null,
  );
  const [selectedVariationGroupId, setSelectedVariationGroupId] = useState<
    string | null
  >(null);
  const [rackLocationFocus, setRackLocationFocus] = useState<RackLocationFocus | null>(null);

  useEffect(() => {
    const startLoader = () => {
      setIntroLeaving(false);
      setShowLoginIntro(true);
    };
    window.addEventListener("wms-login-loader-start", startLoader);
    return () => window.removeEventListener("wms-login-loader-start", startLoader);
  }, []);

  useEffect(() => {
    if (!session || !showLoginIntro) return;
    setIntroLeaving(true);
    const timer = window.setTimeout(() => setShowLoginIntro(false), 420);
    return () => window.clearTimeout(timer);
  }, [session, showLoginIntro]);

  const openProductInformation = (code: string, groupId: string) => {
    setSelectedProductCode(code);
    setSelectedVariationGroupId(groupId);
    setActive("Information");
  };

  const openRackLocation = (target: RackLocationFocus) => {
    setRackLocationFocus(target);
    setActive("Racks");
  };

  const selectSection = (section: string) => {
    setActive(section);
    setMobileNavigationOpen(false);
  };

  return (
    <>
    {!session && <Login />}
    {session && (
    <DeletionConfirmationProvider>
      <CatalogProvider>
      <div
        className={`app-shell ${sidebarCollapsed ? "sidebar-collapsed" : ""} ${mobileNavigationOpen ? "mobile-navigation-open" : ""} ${showLoginIntro ? "app-entering" : ""}`}
      >
        <button className="navigation-scrim" aria-label="Close navigation" onClick={() => setMobileNavigationOpen(false)} />
        <Sidebar
          active={active}
          onSelect={selectSection}
          collapsed={sidebarCollapsed}
          onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
          onClose={() => setMobileNavigationOpen(false)}
        />
        <nav className="phone-navigation" aria-label="Main destinations">
          {[{ name: "Home", icon: House }, { name: "Inventory", icon: Package }, { name: "Racks", icon: Layers3 }].map(({ name, icon: Icon }) => (
            <button key={name} className={active === name ? "active" : ""} aria-current={active === name ? "page" : undefined} onClick={() => selectSection(name)}>
              <Icon size={22} aria-hidden="true" /><span>{name}</span>
            </button>
          ))}
          <button onClick={() => setMobileNavigationOpen(true)} aria-expanded={mobileNavigationOpen}><Menu size={22} aria-hidden="true" /><span>More</span></button>
        </nav>
        <MainContent
          active={active}
          onSection={selectSection}
          onOpenNavigation={() => setMobileNavigationOpen(true)}
          selectedProductCode={selectedProductCode}
          selectedVariationGroupId={selectedVariationGroupId}
          onOpenProductInformation={openProductInformation}
          rackLocationFocus={rackLocationFocus}
          onOpenRackLocation={openRackLocation}
          onClearRackLocation={() => setRackLocationFocus(null)}
        />
      </div>
      </CatalogProvider>
    </DeletionConfirmationProvider>
    )}
    {showLoginIntro && (
      <div className={`login-intro ${introLeaving ? "is-leaving" : "is-visible"}`} aria-live="polite" aria-label={session ? "Opening warehouse" : "Signing you in"}>
        <div className="login-intro-content">
          <img src={warehouseLogo} alt="3D Warehouse" />
          <span>{session ? "Opening your warehouse" : "Signing you in"}</span>
          <div className="login-intro-loader"><i /></div>
        </div>
      </div>
    )}
    </>
  );
}
