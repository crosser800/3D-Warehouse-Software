import "./sidebar.css";
import { X } from "lucide-react";
import Icon from "./Icon";
import { useAuth } from "../../auth/AuthContext";
import warehouseLogo from "../../assets/Logo-Yellow.png";

const items = [
  "Home",
  "Inventory",
  "Racks",
  "Information",
  "History",
  "Accounts",
  "Settings",
];
const icons: Record<
  string,
  "home" | "inventory" | "racks" | "info" | "history" | "accounts" | "settings"
> = {
  Home: "home",
  Inventory: "inventory",
  Racks: "racks",
  Information: "info",
  History: "history",
  Accounts: "accounts",
  Settings: "settings",
};

export default function Sidebar({
  active,
  onSelect,
  collapsed,
  onToggle,
  onClose,
}: {
  active: string;
  onSelect: (item: string) => void;
  collapsed: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  const { permissions } = useAuth();
  return (
    <aside className={`sidebar ${collapsed ? "collapsed" : ""}`}>
      <button type="button" className="mobile-close-button" onClick={onClose} aria-label="Close navigation">
        <X size={20} aria-hidden="true" />
      </button>
      <button
        className="brand"
        tabIndex={collapsed ? 0 : -1}
        onClick={collapsed ? onToggle : undefined}
        aria-label={collapsed ? "Open sidebar" : "WMS logo"}
        title={collapsed ? "Open sidebar" : undefined}
      >
        <img className="brand-logo" src={warehouseLogo} alt="" />
        <div>
          <b>2B WMS</b>
          <small>Warehouse OS</small>
        </div>
      </button>
      <div className="workspace-label">WORKSPACE</div>
      <nav>
        {items.filter((item) => permissions.includes(item)).map((item) => (
          <button
            key={item}
            title={collapsed ? item : undefined}
            aria-current={active === item ? "page" : undefined}
            className={active === item ? "active" : ""}
            onClick={() => onSelect(item)}
          >
            <span className="nav-icon">
              <Icon name={icons[item]} />
            </span>
            <span className="nav-label">{item}</span>
          </button>
        ))}
      </nav>
      {!collapsed && (
        <button
          className="collapse-button"
          onClick={onToggle}
          aria-label="Collapse sidebar"
          title="Collapse sidebar"
        >
          <Icon name="arrow" size={18} />
        </button>
      )}
    </aside>
  );
}
