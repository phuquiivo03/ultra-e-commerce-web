import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bot,
  Box,
  Check,
  Copy,
  Ellipsis,
  ChevronDown,
  ChevronRight,
  Cpu,
  CreditCard,
  Headphones,
  Heart,
  MapPin,
  Menu,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Star,
  Truck,
  Wifi,
  UserRound,
  X,
  LayoutGrid,
  List,
  GitCompareArrows,
  RotateCcw,
  type LucideIcon,
  ShoppingCart,
} from "lucide-react";

export type IconName =
  | "arrow-right"
  | "arrow-up-right"
  | "book-open"
  | "box"
  | "check"
  | "copy"
  | "ellipsis"
  | "chevron-down"
  | "chevron-right"
  | "cpu"
  | "credit-card"
  | "headphones"
  | "heart"
  | "map-pin"
  | "menu"
  | "minus"
  | "plus"
  | "robot"
  | "search"
  | "shield-check"
  | "shopping-bag"
  | "sliders"
  | "sparkles"
  | "star"
  | "truck"
  | "wifi"
  | "user"
  | "close"
  | "grid"
  | "list"
  | "compare"
  | "reset";

const icons: Record<IconName, LucideIcon> = {
  "arrow-right": ArrowRight,
  "arrow-up-right": ArrowUpRight,
  "book-open": BookOpen,
  box: Box,
  check: Check,
  copy: Copy,
  ellipsis: Ellipsis,
  "chevron-down": ChevronDown,
  "chevron-right": ChevronRight,
  cpu: Cpu,
  "credit-card": CreditCard,
  headphones: Headphones,
  heart: Heart,
  "map-pin": MapPin,
  menu: Menu,
  minus: Minus,
  plus: Plus,
  robot: Bot,
  search: Search,
  "shield-check": ShieldCheck,
  "shopping-bag": ShoppingCart,
  sliders: SlidersHorizontal,
  sparkles: Sparkles,
  star: Star,
  truck: Truck,
  wifi: Wifi,
  user: UserRound,
  close: X,
  grid: LayoutGrid,
  list: List,
  compare: GitCompareArrows,
  reset: RotateCcw,
};

type IconProps = {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
};

export function Icon({
  name,
  size = 20,
  strokeWidth = 1.8,
  className,
}: IconProps) {
  const IconComponent = icons[name];
  return (
    <IconComponent
      aria-hidden="true"
      className={className}
      size={size}
      strokeWidth={strokeWidth}
    />
  );
}
