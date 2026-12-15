import {
  Bell,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Clock3,
  DoorOpen,
  FlaskConical,
  Grid2X2,
  Home,
  Image,
  Info,
  Moon,
  MoreHorizontal,
  Package,
  PackageOpen,
  Search,
  ShieldCheck,
  Sprout,
  Settings,
  Sun,
  Users,
  Hammer,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export type IconName =
  | "home"
  | "inventory"
  | "racks"
  | "info"
  | "history"
  | "accounts"
  | "settings"
  | "search"
  | "bell"
  | "sun"
  | "moon"
  | "arrow"
  | "image"
  | "chevronLeft"
  | "chevronRight"
  | "chemical"
  | "door"
  | "garden"
  | "handTools"
  | "hardware"
  | "safety"
  | "packaging"
  | "more";

const icons: Record<IconName, LucideIcon> = {
  home: Home,
  inventory: Package,
  racks: Grid2X2,
  info: Info,
  history: Clock3,
  accounts: Users,
  settings: Settings,
  search: Search,
  bell: Bell,
  sun: Sun,
  moon: Moon,
  arrow: ChevronRight,
  image: Image,
  chevronLeft: ChevronLeft,
  chevronRight: ChevronRight,
  chemical: FlaskConical,
  door: DoorOpen,
  garden: Sprout,
  handTools: Hammer,
  hardware: Wrench,
  safety: ShieldCheck,
  packaging: PackageOpen,
  more: MoreHorizontal,
};

export default function Icon({
  name,
  size = 18,
}: {
  name: IconName;
  size?: number;
}) {
  const Component = icons[name] ?? Boxes;
  return <Component size={size} strokeWidth={1.9} aria-hidden="true" />;
}
