import { House, Package, Layers3, Menu, Info, Clock3, UsersRound, Settings } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
  const { session, loading, permissions } = useAuth();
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
  const [rackLayoutDirty, setRackLayoutDirty] = useState(false);
  const [pendingRackTransition, setPendingRackTransition] = useState<(() => void) | null>(null);
  const rackPromptRef = useRef<HTMLElement>(null);
  const rackPromptCancelRef = useRef<HTMLButtonElement>(null);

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

  const requestRackTransition = (continueTransition: () => void) => {
    if (rackLayoutDirty) setPendingRackTransition(() => continueTransition);
    else continueTransition();
  };

  const selectSection = (section: string) => {
    const navigate = () => {
      setActive(section);
      setMobileNavigationOpen(false);
    };
    if (active === "Racks" && section !== active) requestRackTransition(navigate);
    else navigate();
  };

  useEffect(() => {
    if (!pendingRackTransition) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    rackPromptCancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setPendingRackTransition(null);
      } else if (event.key === "Tab") {
        const buttons = rackPromptRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
        if (!buttons?.length) return;
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previousFocus?.focus?.();
    };
  }, [pendingRackTransition]);

  const leaveRackWithoutSaving = () => {
    const continueTransition = pendingRackTransition;
    setPendingRackTransition(null);
    setRackLayoutDirty(false);
    continueTransition?.();
  };

  return (
    <div className="app-scroll">
    {!session && !loading && <Login />}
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
          {[{ name: "Home", icon: House }, { name: "Inventory", icon: Package }, { name: "Racks", icon: Layers3 }].filter(({ name }) => permissions.includes(name)).map(({ name, icon: Icon }) => (
            <button key={name} className={active === name ? "active" : ""} aria-current={active === name ? "page" : undefined} onClick={() => selectSection(name)}>
              <Icon size={22} aria-hidden="true" /><span>{name}</span>
            </button>
          ))}
          <button onClick={() => setMobileNavigationOpen(true)} aria-expanded={mobileNavigationOpen}><Menu size={22} aria-hidden="true" /><span>More</span></button>
        </nav>
        <nav className="tablet-navigation" aria-label="Main destinations">
          {[
            { name: "Home", icon: House }, { name: "Inventory", icon: Package },
            { name: "Racks", icon: Layers3 }, { name: "Information", icon: Info },
            { name: "History", icon: Clock3 }, { name: "Accounts", icon: UsersRound },
            { name: "Settings", icon: Settings },
          ].filter(({ name }) => permissions.includes(name)).map(({ name, icon: Icon }) => (
            <button key={name} className={active === name ? "active" : ""} aria-current={active === name ? "page" : undefined} onClick={() => selectSection(name)}>
              <Icon size={20} aria-hidden="true" /><span>{name}</span>
            </button>
          ))}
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
          onRackLayoutDirtyChange={setRackLayoutDirty}
          onRequestRackTransition={requestRackTransition}
        />
      </div>
      {pendingRackTransition && (
        <div className="rack-leave-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setPendingRackTransition(null);
        }}>
          <section ref={rackPromptRef} className="rack-leave-dialog" role="alertdialog" aria-modal="true" aria-labelledby="rack-leave-title" aria-describedby="rack-leave-message">
            <h2 id="rack-leave-title">Unsaved rack changes</h2>
            <p id="rack-leave-message">Your rack overview has unsaved changes. Leave without saving and those changes will be discarded.</p>
            <div>
              <button ref={rackPromptCancelRef} type="button" onClick={() => setPendingRackTransition(null)}>Stay here</button>
              <button type="button" className="rack-leave-confirm" onClick={leaveRackWithoutSaving}>Discard and continue</button>
            </div>
          </section>
        </div>
      )}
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
    </div>
  );
}
