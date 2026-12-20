// The build palette: every tool, its button label, icon and keyboard shortcut.
import type { BuildingKind } from "../game/catalog";

export type Tool =
  | { type: "none" }
  | { type: "road" }
  | { type: "bridge" }
  | { type: "tree" }
  | { type: "remove" }
  | { type: "bulldoze" }
  | { type: "build"; kind: BuildingKind };

export interface ToolButton {
  id: string;
  label: string;
  icon: string;
  key?: string;
  tool: Tool;
  hint: string;
}

const build = (kind: BuildingKind, label: string, icon: string, key?: string): ToolButton => ({
  id: kind,
  label,
  icon,
  key,
  tool: { type: "build", kind },
  hint: "Click to place. R turns it. It faces the nearest road by itself.",
});

export const PALETTE: { title: string; buttons: ToolButton[] }[] = [
  {
    title: "Roads",
    buttons: [
      { id: "road", label: "Road", icon: "🛣️", key: "1", tool: { type: "road" }, hint: "Click a start tile, then an end tile. Right-click or Esc cancels." },
      { id: "bridge", label: "Bridge", icon: "🌉", key: "2", tool: { type: "bridge" }, hint: "Click on one bank, then the other. Bridges run straight." },
    ],
  },
  {
    title: "Homes",
    buttons: [build("house", "House", "🏠", "3"), build("apartment", "Apartments", "🏢", "4"), build("myhouse", "My house", "⭐", "H")],
  },
  { title: "Work", buttons: [build("office", "Office tower", "🏙️", "5")] },
  {
    title: "Shops",
    buttons: [
      build("shop_clothing", "Clothing", "👗"),
      build("shop_furniture", "Furniture", "🛋️"),
      build("shop_appliance", "Appliances", "📺"),
      build("cafe", "Cafe", "☕"),
      build("bakery", "Bakery", "🥐"),
      build("grocery", "Grocery", "🥬"),
      build("bookshop", "Bookshop", "📚"),
    ],
  },
  { title: "Civic", buttons: [build("bank", "Bank", "🏦"), build("museum", "Museum", "🏛️"), build("park", "Park", "⛲", "6")] },
  {
    title: "Nature and clearing",
    buttons: [
      { id: "tree", label: "Tree", icon: "🌳", key: "7", tool: { type: "tree" }, hint: "Click to plant a tree on empty land." },
      { id: "remove", label: "Remove", icon: "✖️", key: "X", tool: { type: "remove" }, hint: "Click a building, road or tree to remove it." },
      { id: "bulldoze", label: "Bulldoze", icon: "🚜", key: "B", tool: { type: "bulldoze" }, hint: "Click one corner, then the other, to clear an area. Your own house is never bulldozed." },
    ],
  },
];

export const PAN_HINT = "Drag to move the map, right-drag or Q/E to turn, wheel or pinch to zoom. WASD also moves.";
