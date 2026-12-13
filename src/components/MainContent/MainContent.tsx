import { useEffect, useRef, useState } from "react";
import { Menu } from "lucide-react";
import styles from "./MainContent.module.css";
import Icon from "../Sidebar/Icon";
import Home from "../Sidebar/Home";
import Inventory from "../Inventory/Inventory";
import Racks from "../Racks/RackOverview/RackOverview";
import Information from "../Sidebar/Information";
import History from "../Sidebar/History";
import Accounts from "../Sidebar/Accounts";
import Settings from "../Sidebar/Settings";
import { useAuth } from "../../auth/AuthContext";
import type { RackLocationFocus } from "../../data/rackStorage";
import { SlotColorProvider } from "../../data/SlotColorContext";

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
  onRackLayoutDirtyChange,
  onRequestRackTransition,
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
  onRackLayoutDirtyChange: (dirty: boolean) => void;
  onRequestRackTransition: (continueTransition: () => void) => void;
}) {
  const { permissions } = useAuth();
  if (!permissions.includes(active)) return <p role="status">You do not have access to this section. Ask a super admin to update your account access.</p>;
  if (active === "Home") return <Home onSection={onSection} />;
  if (active === "Inventory")
    return <Inventory onProceed={onOpenProductInformation} onOpenRackLocation={onOpenRackLocation} />;
  if (active === "Racks") return <Racks focusTarget={rackLocationFocus} onClearFocus={onClearRackLocation} onLayoutDirtyChange={onRackLayoutDirtyChange} onRequestTransition={onRequestRackTransition} />;
  if (active === "Information")
    return (
      <Information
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
  onRackLayoutDirtyChange,
  onRequestRackTransition,
  onOpenNavigation,
}: {
  active: string;
  onSection: (name: string) => void;
  selectedProductCode: string | null;
  selectedVariationGroupId: string | null;
  onOpenProductInformation: (code: string, groupId: string) => void;
  rackLocationFocus: RackLocationFocus | null;
  onOpenRackLocation: (target: RackLocationFocus) => void;
  onClearRackLocation: () => void;
  onRackLayoutDirtyChange: (dirty: boolean) => void;
  onRequestRackTransition: (continueTransition: () => void) => void;
  onOpenNavigation: () => void;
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
        <button type="button" className="mobile-menu-button" onClick={onOpenNavigation} aria-label="Open navigation">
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
          <button className="bell">
            <Icon name="bell" size={17} />
            <i />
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
                <button onClick={() => { void logout().catch((error: Error) => setLogoutError(error.message)); }}>Sign out</button>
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
          onRackLayoutDirtyChange={onRackLayoutDirtyChange}
          onRequestRackTransition={onRequestRackTransition}
      /></SlotColorProvider>
      </div>
    </main>
  );
}
