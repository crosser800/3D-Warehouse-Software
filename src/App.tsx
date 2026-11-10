import { useState } from "react";
import "./App.css";
import Sidebar from "./components/Sidebar/Sidebar";
import MainContent from "./components/MainContent/MainContent";
import { CatalogProvider } from "./data/CatalogContext";
import Login from "./auth/Login";
import { useAuth } from "./auth/AuthContext";
import { DeletionConfirmationProvider } from "./components/common/DeletionConfirmation";
import type { RackLocationFocus } from "./data/rackStorage";

export default function App() {
  const { session, demoMode } = useAuth();
  if (!session && !demoMode) return <Login />;
  const [active, setActive] = useState("Home");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [selectedProductCode, setSelectedProductCode] = useState<string | null>(
    null,
  );
  const [selectedVariationGroupId, setSelectedVariationGroupId] = useState<
    string | null
  >(null);
  const [rackLocationFocus, setRackLocationFocus] = useState<RackLocationFocus | null>(null);

  const openProductInformation = (code: string, groupId: string) => {
    setSelectedProductCode(code);
    setSelectedVariationGroupId(groupId);
    setActive("Information");
  };

  const openRackLocation = (target: RackLocationFocus) => {
    setRackLocationFocus(target);
    setActive("Racks");
  };

  return (
    <DeletionConfirmationProvider>
      <CatalogProvider>
      <div
        className={`app-shell ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}
      >
        <Sidebar
          active={active}
          onSelect={setActive}
          collapsed={sidebarCollapsed}
          onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
        />
        <MainContent
          active={active}
          onSection={setActive}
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
  );
}
