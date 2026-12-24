// The build palette: every tool, its button label, icon and keyboard shortcut. Text comes from i18n keys.
import type { BuildingKind } from "../game/catalog";
import type { StringKey } from "./i18n";

export type Tool =
  | { type: "none" }
  | { type: "road" }
  | { type: "bridge" }
  | { type: "tree" }
  | { type: "remove" }
  | { type: "bulldoze" }
  | { type: "move" }
  | { type: "copy" }
  | { type: "build"; kind: BuildingKind };

export interface ToolButton {
  id: string;
  label: StringKey;
  icon: string;
  key?: string;
  tool: Tool;
  hint: StringKey;
}

const build = (kind: BuildingKind, icon: string, key?: string): ToolButton => ({
  id: kind,
  label: `kind.${kind}` as StringKey,
  icon,
  key,
  tool: { type: "build", kind },
  hint: "hint.build",
});

export const PALETTE: { title: StringKey; buttons: ToolButton[] }[] = [
  {
    title: "pal.roads",
    buttons: [
      { id: "road", label: "tool.road", icon: "🛣", key: "1", tool: { type: "road" }, hint: "hint.road" },
      { id: "bridge", label: "tool.bridge", icon: "🌉", key: "2", tool: { type: "bridge" }, hint: "hint.bridge" },
    ],
  },
  { title: "pal.homes", buttons: [build("house", "🏠", "3"), build("apartment", "🏢", "4"), build("myhouse", "⭐", "H")] },
  { title: "pal.work", buttons: [build("office", "🏙", "5")] },
  {
    title: "pal.shops",
    buttons: [build("shop_clothing", "👗"), build("shop_furniture", "🛋"), build("shop_appliance", "📺"), build("cafe", "☕"), build("bakery", "🥐"), build("grocery", "🥬"), build("bookshop", "📚")],
  },
  { title: "pal.civic", buttons: [build("bank", "🏦"), build("museum", "🏛"), build("park", "⛲", "6"), build("plaza", "⛲")] },
  {
    title: "pal.services",
    buttons: [
      build("school", "🏫"), build("clinic", "🏥"), build("fire", "🚒"), build("police", "👮"), build("library", "📖"),
      build("power", "☀"), build("water", "💧"), build("recycling", "♻"), build("busstop", "🚏"), build("station", "🚉"),
    ],
  },
  {
    title: "pal.nature",
    buttons: [
      { id: "tree", label: "tool.tree", icon: "🌳", key: "7", tool: { type: "tree" }, hint: "hint.tree" },
      { id: "remove", label: "tool.remove", icon: "✖", key: "X", tool: { type: "remove" }, hint: "hint.remove" },
      { id: "bulldoze", label: "tool.bulldoze", icon: "🚜", key: "B", tool: { type: "bulldoze" }, hint: "hint.bulldoze" },
    ],
  },
  {
    title: "pal.edit",
    buttons: [
      { id: "move", label: "tool.move", icon: "✥", key: "M", tool: { type: "move" }, hint: "hint.move" },
      { id: "copy", label: "tool.copy", icon: "⧉", key: "C", tool: { type: "copy" }, hint: "hint.copy" },
    ],
  },
];

export const PAN_HINT: StringKey = "hint.pan";
