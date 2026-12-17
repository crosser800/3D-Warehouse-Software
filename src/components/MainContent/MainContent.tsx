import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Menu } from "lucide-react";
import styles from "./MainContent.module.css";
import Icon from "../Sidebar/Icon";
import Home from "../Sidebar/Home";
import Inventory from "../Inventory/Inventory";
import Information from "../Sidebar/Information";
import History from "../Sidebar/History";
import Accounts from "../Sidebar/Accounts";
import Settings from "../Sidebar/Settings";
import { useAuth } from "../../auth/AuthContext";
import type { RackLocationFocus } from "../../data/rackStorage";
import { SlotColorProvider } from "../../data/SlotColorContext";

const Racks = lazy(() => import("../Racks/RackOverview/RackOverview").catch(() => ({
  default: () => <p role="alert">Couldn’t load the rack editor. <button onClick={() => window.location.reload()}>Reload app</button></p>,
})));

function ActiveSection({
  active,
  onHome,
  onSection,
  selectedProductCode,
  selectedVariationGroupId,
  onOpenProductInformation,
  rackLocationFocus,
  onOpenRackLocation,
  onClearRackLocation,
  onSectionDirtyChange,
  onRequestTransition,
}: {
  active: string;
  onHome: () => void;
  onSection: (name: string) => void;
  selectedProductCode: string | null;
  selectedVariationGroupId: string | null;
  onOpenProductInformation: (code: string, groupId: string) => void;
  rackLocationFocus: RackLocationFocus | null;
  onOpenRackLocation: (target: RackLocationFocus) => void;
  onClearRackLocation: () => void;
  onSectionDirtyChange: (dirty: boolean) => void;
  onRequestTransition: (continueTransition: () => void) => void;
}) {
  const { permissions } = useAuth();
  if (!permissions.includes(active)) return <p role="status">You do not have access to this section. Ask a super admin to update your account access.</p>;
  if (active === "Home") return <Home onSection={onSection} />;
  if (active === "Inventory")
    return <Inventory onProceed={onOpenProductInformation} onOpenRackLocation={onOpenRackLocation} />;
  if (active === "Racks") return (
    <Suspense fallback={<p role="status">Loading warehouse map…</p>}>
      <Racks focusTarget={rackLocationFocus} onClearFocus={onClearRackLocation} onLayoutDirtyChange={onSectionDirtyChange} onRequestTransition={onRequestTransition} />
    </Suspense>
  );
  if (active === "Information")
    return (
      <Information
        onDirtyChange={onSectionDirtyChange}
        initialProductCode={selectedProductCode}
        initialVariationGroupId={selectedVariationGroupId}
      />
    );
  if (active === "History") return <History onHome={onHome} />;
  if (active === "Accounts") return <Accounts onHome={onHome} />;
  return <Settings onHome={onHome} />;
}

export default function MainContent({
  active,
  onSection,
  selectedProductCode,
  selectedVariationGroupId,
  onOpenProductInformation,
  rackLocationFocus,
  onOpenRackLocation,
  onClearRackLocation,
  onSectionDirtyChange,
  onRequestTransition,
  onOpenNavigation,
  navigationOpen,
}: {
  active: string;
  onSection: (name: string) => void;
  selectedProductCode: string | null;
  selectedVariationGroupId: string | null;
  onOpenProductInformation: (code: string, groupId: string) => void;
  rackLocationFocus: RackLocationFocus | null;
  onOpenRackLocation: (target: RackLocationFocus) => void;
  onClearRackLocation: () => void;
  onSectionDirtyChange: (dirty: boolean) => void;
  onRequestTransition: (continueTransition: () => void) => void;
  onOpenNavigation: (button: HTMLElement) => void;
  navigationOpen: boolean;
}) {
  const { session, logout } = useAuth();
  const [profileOpen, setProfileOpen] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const profileRef = useRef<HTMLDivElement>(null);
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    localStorage.getItem("wms-theme") === "dark" ? "dark" : "light",
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("wms-theme", theme);
  }, [theme]);

  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!profileRef.current?.contains(event.target as Node)) setProfileOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const cycleTheme = () => setTheme(theme === "light" ? "dark" : "light");

  return (
    <main className={`${styles.mainContent} main-content`}>
      <header className="topbar">
        <button type="button" className="mobile-menu-button" onClick={event => onOpenNavigation(event.currentTarget)} aria-expanded={navigationOpen} aria-label="Open navigation">
          <Menu size={22} strokeWidth={2.2} aria-hidden="true" />
        </button>
        <div className="crumb">
          Workspace <b>/</b> <strong>{active}</strong>
        </div>
        <div className="top-actions">
          <button
            className="theme-button"
            onClick={cycleTheme}
            title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
            aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
          >
            <Icon name={theme === "light" ? "sun" : "moon"} size={19} />
          </button>
          <div className="top-profile" ref={profileRef}>
            <button className="top-avatar" onClick={() => setProfileOpen((open) => !open)}
              aria-label="Open account menu" aria-expanded={profileOpen}>
              {session?.user.email?.slice(0, 2).toUpperCase() ?? "AC"}
            </button>
            {profileOpen && (
              <div className="profile-dropdown">
                <span>Signed in as</span>
                <strong>{session?.user.email ?? "Account"}</strong>
                <button onClick={() => onRequestTransition(() => {
                  void logout().catch((error: Error) => {
                    setProfileOpen(true);
                    setLogoutError(error.message);
                  });
                })}>Sign out</button>
                {logoutError && <p role="alert">{logoutError}</p>}
              </div>
            )}
          </div>
        </div>
      </header>
      <div className="page-wrap">
      <SlotColorProvider><ActiveSection
          active={active}
          onHome={() => onSection("Home")}
          onSection={onSection}
          selectedProductCode={selectedProductCode}
          selectedVariationGroupId={selectedVariationGroupId}
          onOpenProductInformation={onOpenProductInformation}
          rackLocationFocus={rackLocationFocus}
          onOpenRackLocation={onOpenRackLocation}
          onClearRackLocation={onClearRackLocation}
          onSectionDirtyChange={onSectionDirtyChange}
          onRequestTransition={onRequestTransition}
      /></SlotColorProvider>
      </div>
    </main>
  );
}
