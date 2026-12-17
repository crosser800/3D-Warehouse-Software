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
  const [sectionDirty, setSectionDirty] = useState(false);
  const [pendingTransition, setPendingTransition] = useState<(() => void) | null>(null);
  const leavePromptRef = useRef<HTMLElement>(null);
  const leavePromptCancelRef = useRef<HTMLButtonElement>(null);
  const [account, setAccount] = useState(session?.user.id);
  if (account !== session?.user.id) {
    setAccount(session?.user.id);
    setActive("Home");
    setSelectedProductCode(null);
    setSelectedVariationGroupId(null);
    setRackLocationFocus(null);
    setSectionDirty(false);
    setPendingTransition(null);
    setMobileNavigationOpen(false);
  }

  const opener = useRef<HTMLElement | null>(null);
  const openNavigation = (button: HTMLElement) => {
    opener.current = button;
    setMobileNavigationOpen(true);
  };
  useEffect(() => {
    if (!mobileNavigationOpen) return;
    const drawer = document.querySelector<HTMLElement>(".app-shell > .sidebar");
    const close = drawer?.querySelector<HTMLButtonElement>(".mobile-close-button");
    if (!drawer || !close) return;
    const trigger = opener.current;
    const background = document.querySelectorAll<HTMLElement>(".app-shell > :is(main,nav)");
    background.forEach(element => { element.inert = true; });
    close.focus({ preventScroll: true });
    const onResize = () => {
      if (!close.getClientRects().length) setMobileNavigationOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileNavigationOpen(false);
      } else if (event.key === "Tab") {
        const buttons = [...drawer.querySelectorAll<HTMLButtonElement>("button:enabled")]
          .filter(button => button.tabIndex >= 0 && button.getClientRects().length);
        const last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === close) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          close.focus();
        }
      }
    };
    window.addEventListener("resize", onResize);
    drawer.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", onResize);
      drawer.removeEventListener("keydown", onKey);
      background.forEach(element => { element.inert = false; });
      trigger?.focus({ preventScroll: true });
    };
  }, [mobileNavigationOpen]);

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

  const requestTransition = (continueTransition: () => void) => {
    if (sectionDirty) setPendingTransition(() => continueTransition);
    else continueTransition();
  };

  const selectSection = (section: string) => {
    const navigate = () => {
      if (section !== active) setSectionDirty(false);
      setActive(section);
    };
    setMobileNavigationOpen(false);
    if (section !== active) requestTransition(navigate);
    else navigate();
  };

  useEffect(() => {
    if (!pendingTransition) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    leavePromptCancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setPendingTransition(null);
      } else if (event.key === "Tab") {
        const buttons = leavePromptRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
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
  }, [pendingTransition]);

  const leaveWithoutSaving = () => {
    const continueTransition = pendingTransition;
    setPendingTransition(null);
    continueTransition?.();
  };

  return (
    <div className="app-scroll">
    {!session && !loading && <Login />}
    {session && (
    <DeletionConfirmationProvider key={session.user.id}>
      <CatalogProvider>
      <div
        className={`app-shell ${sidebarCollapsed ? "sidebar-collapsed" : ""} ${mobileNavigationOpen ? "mobile-navigation-open" : ""} ${showLoginIntro ? "app-entering" : ""}`}
      >
        <div className="navigation-scrim" aria-hidden="true" onClick={() => setMobileNavigationOpen(false)} />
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
          <button onClick={event => openNavigation(event.currentTarget)} aria-expanded={mobileNavigationOpen}><Menu size={22} aria-hidden="true" /><span>More</span></button>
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
          onOpenNavigation={openNavigation}
          navigationOpen={mobileNavigationOpen}
          selectedProductCode={selectedProductCode}
          selectedVariationGroupId={selectedVariationGroupId}
          onOpenProductInformation={openProductInformation}
          rackLocationFocus={rackLocationFocus}
          onOpenRackLocation={openRackLocation}
          onClearRackLocation={() => setRackLocationFocus(null)}
          onSectionDirtyChange={setSectionDirty}
          onRequestTransition={requestTransition}
        />
      </div>
      {pendingTransition && (
        <div className="rack-leave-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setPendingTransition(null);
        }}>
          <section ref={leavePromptRef} className="rack-leave-dialog" role="alertdialog" aria-modal="true" aria-labelledby="rack-leave-title" aria-describedby="rack-leave-message">
            <h2 id="rack-leave-title">{active === "Information" ? "Unsaved inventory changes" : "Unsaved rack changes"}</h2>
            <p id="rack-leave-message">{active === "Information"
              ? "Leaving Information will discard unsaved stock quantities and settings across all warehouses."
              : "Your rack overview has unsaved changes. Leave without saving and those changes will be discarded."}</p>
            <div>
              <button ref={leavePromptCancelRef} type="button" onClick={() => setPendingTransition(null)}>Stay here</button>
              <button type="button" className="rack-leave-confirm" onClick={leaveWithoutSaving}>Discard and continue</button>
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
