// The build palette: every tool, its button label, icon and keyboard shortcut. Text comes from i18n keys.
import type { BuildingKind } from "../game/catalog";
import type { StringKey } from "./i18n";
import type { TerraMode } from "../game/terraform";

export type Tool =
  | { type: "none" }
  | { type: "road" }
  | { type: "bridge" }
  | { type: "tree" }
  | { type: "remove" }
  | { type: "bulldoze" }
  | { type: "move" }
  | { type: "copy" }
  | { type: "path" }
  | { type: "rail" }
  | { type: "zone"; zone: number }
  | { type: "select" }
  | { type: "stamp" }
  | { type: "library" }
  | { type: "terrain"; mode: TerraMode }
  | { type: "line"; kind: "power" | "water" }
  | { type: "unline" }
  | { type: "route"; line: number }
  | { type: "oneway" }
  | { type: "junction" }
  | { type: "cycle" }
  // Phase 4, Y1: paint a pack building look onto buildings (null: back to the usual look).
  | { type: "look"; look: string | null }
  // Phase 5, AE: click a building to give it its own colours and sign.
  | { type: "customise" }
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
      { id: "path", label: "tool.path", icon: "🚶", key: "P", tool: { type: "path" }, hint: "hint.path" },
      { id: "rail", label: "tool.rail", icon: "🛤", key: "L", tool: { type: "rail" }, hint: "hint.rail" },
      { id: "oneway", label: "tool.oneway", icon: "⬆", tool: { type: "oneway" }, hint: "hint.oneway" },
      { id: "junction", label: "tool.junction", icon: "⭕", tool: { type: "junction" }, hint: "hint.junction" },
      { id: "cycle", label: "tool.cycle", icon: "🚲", tool: { type: "cycle" }, hint: "hint.cycle" },
    ],
  },
  {
    title: "pal.zones",
    buttons: [
      { id: "zone1", label: "tool.zoneHome", icon: "🏘", key: "Z", tool: { type: "zone", zone: 1 }, hint: "hint.zone" },
      { id: "zone2", label: "tool.zoneShop", icon: "🏪", tool: { type: "zone", zone: 2 }, hint: "hint.zone" },
      { id: "zone3", label: "tool.zoneOffice", icon: "🏢", tool: { type: "zone", zone: 3 }, hint: "hint.zone" },
      { id: "zone0", label: "tool.dezone", icon: "⌫", tool: { type: "zone", zone: 0 }, hint: "hint.dezone" },
    ],
  },
  {
    title: "pal.terrain",
    buttons: [
      { id: "terrain-dig", label: "tool.dig", icon: "💧", tool: { type: "terrain", mode: "dig" }, hint: "hint.dig" },
      { id: "terrain-fill", label: "tool.fill", icon: "⛰", tool: { type: "terrain", mode: "fill" }, hint: "hint.fill" },
      { id: "terrain-raise", label: "tool.raise", icon: "▲", key: "U", tool: { type: "terrain", mode: "raise" }, hint: "hint.raise" },
      { id: "terrain-lower", label: "tool.lower", icon: "▼", key: "J", tool: { type: "terrain", mode: "lower" }, hint: "hint.lower" },
      { id: "terrain-level", label: "tool.level", icon: "═", tool: { type: "terrain", mode: "level" }, hint: "hint.level" },
      { id: "terrain-smooth", label: "tool.smooth", icon: "≈", tool: { type: "terrain", mode: "smooth" }, hint: "hint.smooth" },
      { id: "terrain-wall", label: "tool.wall", icon: "▥", tool: { type: "terrain", mode: "wall" }, hint: "hint.wall" },
    ],
  },
  {
    title: "pal.utilities",
    buttons: [
      { id: "line-power", label: "tool.powerLine", icon: "⚡", tool: { type: "line", kind: "power" }, hint: "hint.powerLine" },
      { id: "line-water", label: "tool.waterPipe", icon: "🚰", tool: { type: "line", kind: "water" }, hint: "hint.waterPipe" },
      { id: "unline", label: "tool.unline", icon: "✂", tool: { type: "unline" }, hint: "hint.unline" },
      build("telecom", "📡"),
    ],
  },
  { title: "pal.homes", buttons: [build("house", "🏠", "3"), build("apartment", "🏢", "4"), build("myhouse", "⭐", "H")] },
  { title: "pal.work", buttons: [build("office", "🏙", "5")] },
  {
    title: "pal.shops",
    buttons: [build("shop_clothing", "👗"), build("shop_furniture", "🛋"), build("shop_appliance", "📺"), build("cafe", "☕"), build("bakery", "🥐"), build("grocery", "🥬"), build("bookshop", "📚")],
  },
  { title: "pal.civic", buttons: [build("bank", "🏦"), build("museum", "🏛"), build("park", "⛲", "6"), build("plaza", "⛲"), build("temple", "⛩"), build("shrine", "⛩"), build("nightmarket", "🏮"), build("tvtower", "🗼"), build("onsen", "♨"), build("reserve", "🦉"), build("campsite", "⛺"), build("theatre", "🎭"), build("cinema", "🎬"), build("stadium", "🏟"), build("hotel", "🏨"), build("ryokan", "🏯")] },
  {
    title: "pal.services",
    buttons: [
      build("school", "🏫"), build("university", "🎓"), build("clinic", "🏥"), build("fire", "🚒"), build("police", "👮"), build("library", "📖"),
      build("power", "☀"), build("wind", "🌬"), build("gasplant", "🏭"), build("water", "💧"), build("floodwall", "🧱"), build("recycling", "♻"), build("busstop", "🚏"), build("tramstop", "🚋"), build("station", "🚉"), build("subway", "🚇"), build("monorail", "🚝"), build("cablecar", "🚡"), build("carpark", "🅿"), build("pier", "⛴"), build("harbour", "⚓"), build("port", "🚢"), build("airport", "✈"),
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
      { id: "select", label: "tool.select", icon: "⬚", key: "V", tool: { type: "select" }, hint: "hint.select" },
      { id: "library", label: "tool.library", icon: "📐", key: "K", tool: { type: "library" }, hint: "hint.library" },
    ],
  },
];

export const PAN_HINT: StringKey = "hint.pan";
