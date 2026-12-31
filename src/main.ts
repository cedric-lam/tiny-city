// Wiring only: creates the game, the view and the UI, loads the save, runs the frame loop and autosaves.
import { MAP_SIZES, MAP_STYLES, type MapStyle } from "./game/terrain";
import { BlueprintLibrary } from "./ui/blueprints";
import { PlacesSheet } from "./ui/places";
import { HomeRoom } from "./ui/home-room";
import { slotsSection } from "./ui/slots";
import { Minimap } from "./ui/minimap";
import { PhotoMode } from "./ui/photo-mode";
import { FESTIVAL_FRAME_EVENTS, frameFor } from "./ui/photo-frames";
import { eventsOn } from "./game/calendar";
import { Tours } from "./ui/tours";
import { Soundscape, loadSound } from "./ui/audio";
import { CATEGORIES } from "./ui/mixer";
import { BUTTON_NAMES, PAD_ACTIONS, conflicts, parseBindings, saveBindings } from "./ui/pad-map";
import { PALETTE } from "./ui/tools";
import { DEFAULT_KEYS, HELD_ACTIONS, KEY_ACTIONS, actionFor, assign, comboOf, conflicts as keyConflicts, heldKey, keys, loadKeys, saveKeys, setKeys, type KeyAction } from "./ui/keymap";
import { Tutorial } from "./ui/tutorial";
import { GamepadInput } from "./ui/gamepad";
import { PackEditor } from "./ui/pack-editor";
import { encodeShare } from "./game/share";
import { PENDING_SCENARIO_KEY, ScenarioSheet, journeysResult } from "./ui/scenarios";
import { PACK2_SCENARIOS } from "./game/scenario";
import { TownHall } from "./ui/townhall";
import { radioLines } from "./game/radio";
import { generatorSection, savedMap, takePending } from "./ui/generator";
import { WORLD_SEED } from "./game/config";
import type { OverlayMode } from "./render/overlay";
import { LANGS, districtName, kindName, refreshText, setLang, setTextFilter, t, type Lang, type StringKey } from "./ui/i18n";
import { Dashboard } from "./ui/dashboard";
import { LifePanel } from "./ui/life-panel";
import { SettingsSheet, applyPacks, installPack, loadSettings } from "./ui/settings";
import type { Quality } from "./game/config";
import { Game } from "./game/game";
import { CityRenderer } from "./render/city-renderer";
import { BoardInput } from "./ui/board-input";
import { Hud, el } from "./ui/hud";
import { Labels } from "./ui/labels";
import { chooseBox } from "./ui/modal";
import { icon, onIconChange, plainText, setIconStyle } from "./ui/icons";
import { DIFFICULTY_IDS } from "./game/difficulty";
import { advise } from "./game/advice";
import { RegionSheet } from "./ui/region-sheet";
import { ClimateSheet } from "./ui/climate-sheet";
import { CultureSheet } from "./ui/culture-sheet";
import { MediaSheet } from "./ui/media-sheet";
import { CouncilSheet, NGPLUS_KEY } from "./ui/council-sheet";
import { CreatorSheet } from "./ui/creator-sheet";
import { StatsSheet } from "./ui/stats-sheet";
import { JournalSheet } from "./ui/journal-sheet";
import { TransitSheet } from "./ui/transit-sheet";
import { Customiser } from "./ui/customiser";
import { HistorySheet } from "./ui/history-sheet";
import { HoodSheet } from "./ui/hood-sheet";
import { LifestyleSheet } from "./ui/lifestyle-sheet";
import { CommerceSheet } from "./ui/commerce-sheet";
import { GuidedTour } from "./ui/guided-tour";
import { isWater } from "./game/terrain";
import { KitEditor } from "./ui/kit-editor";

// Emoji in labels fall back to plain symbols where this machine has no emoji font (phase 4, L4).
setTextFilter(plainText);
onIconChange(refreshText);

const QUALITY_KEY = "tiny-city.quality";
const DAY_SHADOWS_KEY = "tiny-city.anime-day-shadows";
const STYLE_KEY = "tiny-city.city-style";
const LANG_KEY = "tiny-city.lang";

function readLang(): Lang {
  try {
    const stored = localStorage.getItem(LANG_KEY);
    if (stored && LANGS.some((l) => l.id === stored)) return stored as Lang;
  } catch {
    // Storage blocked: follow the browser.
  }
  const nav = (navigator.language || "en").toLowerCase();
  return nav.startsWith("zh") ? "zh-Hant" : nav.startsWith("ja") ? "ja" : "en";
}
setLang(readLang());
const AUTOSAVE_DELAY = 1.2;

const app = document.getElementById("app")!;
// A generator run on a new map waits for this start; otherwise start on the map of the saved city.
const pendingGen = takePending();
// New Game Plus (phase 4, X2): a fresh, empty map, with your own life carried over.
const ngPlus = (() => {
  try {
    const raw = localStorage.getItem(NGPLUS_KEY);
    localStorage.removeItem(NGPLUS_KEY);
    const d = raw ? JSON.parse(raw) : null;
    if (!d || !Number.isInteger(d.map) || d.map < 0 || d.map >= 2 ** 31 || !(MAP_SIZES as readonly number[]).includes(d.size) || !MAP_STYLES.includes(d.style)) return null;
    return { seed: d.map as number, size: d.size as number, style: d.style as MapStyle, carry: d.carry as unknown };
  } catch {
    return null;
  }
})();
// A pack-2 scenario with a map of its own (phase 5, AB): the page restarts on that map.
const pendingScenario = (() => {
  try {
    const raw = localStorage.getItem(PENDING_SCENARIO_KEY);
    localStorage.removeItem(PENDING_SCENARIO_KEY);
    const key = raw ? JSON.parse(raw)?.key : null;
    return PACK2_SCENARIOS.find((s) => s.key === key && s.map) ?? null;
  } catch {
    return null;
  }
})();
const startMap = pendingScenario?.map ? { seed: pendingScenario.map.seed, size: pendingScenario.map.size, style: pendingScenario.map.style } : ngPlus ? { seed: ngPlus.seed, size: ngPlus.size, style: ngPlus.style } : pendingGen ? { seed: pendingGen.map, size: pendingGen.size, style: pendingGen.style } : savedMap(WORLD_SEED);
const game = new Game(startMap.seed, startMap.size, startMap.style);
const view = new CityRenderer(app, game);
const input = new BoardInput(game, view, view.renderer.domElement);
const labels = new Labels(document.body, game, view);

function readQuality(): Quality {
  try {
    const q = localStorage.getItem(QUALITY_KEY);
    if (q === "low" || q === "balanced" || q === "high") return q;
  } catch {
    // Storage blocked: use the default.
  }
  return "balanced";
}

let savedStamp = -1;
let saveTimer = -1;
let lastSavedView = "";
function saveNow(): void {
  const v = view.getView();
  const r = game.saveTo(localStorage, v);
  if (r.ok) {
    savedStamp = game.changeStamp;
    lastSavedView = JSON.stringify(v);
  }
  // A full-storage note (spare copies removed) or a refusal is shown like any game message.
  if (r.message !== "Saved.") game.message = { ok: r.ok, message: r.message };
}

let chosenOverlay: OverlayMode = "none";
let dayShadows = true;
try {
  dayShadows = localStorage.getItem(DAY_SHADOWS_KEY) !== "off";
} catch {
  // Storage blocked: shadows on.
}

const hud = new Hud(document.body, {
  selectTool: (tool) => input.setTool(tool),
  setClockSpeed: (i) => game.setClockSpeed(i),
  setHour: (h) => game.clock.setHour(h),
  toggleAutoGrow: () => game.toggleAutoGrow(),
  save: () => {
    saveNow();
    game.message = { ok: true, message: `Saved ${game.city.buildings.size} buildings to this browser.` };
  },
  load: () => {
    const r = game.loadFrom(localStorage);
    if (r.ok) {
      view.setView(r.view);
      savedStamp = game.changeStamp;
    }
  },
  newCity: async () => {
    // Phase 4, M: choose the difficulty for the new city (the text was English-only before).
    const choice = await chooseBox(t("newgame.title"), t("newgame.text"), DIFFICULTY_IDS.map((id) => ({ value: id, label: t(`diff.${id}` as StringKey), desc: t(`diff.${id}.desc` as StringKey) })), game.sim.difficulty, t("newgame.start"));
    if (!choice) return;
    game.newCity(choice);
    saveNow();
  },
  setQuality: (q) => {
    game.setQuality(q);
    view.setQuality(q);
    hud.setQuality(q);
    try {
      localStorage.setItem(QUALITY_KEY, q);
    } catch {
      // Not important.
    }
  },
  expandHouse: () => game.expandMyHouse(),
  togglePreview: () => {
    const on = !view.previewOn;
    input.setTool({ type: "none" });
    if (on && game.autoGrowing) game.toggleAutoGrow();
    view.setPreview(on);
    hud.setPreview(on);
    if (on && game.clock.night() > 0.5) game.clock.setHour(13);
    game.message = on
      ? { ok: true, message: "Anime style preview: one prototype district. Try Day and Dusk. Your city is not changed." }
      : { ok: true, message: "Back to your city." };
  },
  setOverlay: (mode) => {
    chosenOverlay = mode as OverlayMode;
    view.overlay.setMode(chosenOverlay);
  },
  setLang: (l) => {
    setLang(l);
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {
      // Not important.
    }
  },
  toggleCityStyle: () => {
    const next = view.style === "anime" ? "classic" : "anime";
    view.setStyle(next);
    hud.setCityStyle(next === "anime");
    try {
      localStorage.setItem(STYLE_KEY, next);
    } catch {
      // Not important.
    }
  },
  toggleDayShadows: () => {
    dayShadows = !dayShadows;
    view.setPreviewDayShadows(dayShadows);
    hud.setDayShadows(dayShadows);
    try {
      localStorage.setItem(DAY_SHADOWS_KEY, dayShadows ? "on" : "off");
    } catch {
      // Not important.
    }
  },
  findHouse: () => {
    const h = game.city.myHouse;
    if (h) view.focus(h.x + h.w / 2, h.z + h.d / 2, 14 + h.w * 3);
  },
});
const dashboard = new Dashboard(game);
dashboard.onGo = (x, z) => {
  dashboard.toggle(false);
  view.focus(x, z, 25);
};
hud.addSideButton("dash.open", () => {
  dashboard.toggle();
  tutorial.opened.add("report");
}, "open-dashboard");
const settingsSheet = new SettingsSheet(game, loadSettings(), (st) => {
  document.body.style.setProperty("--ui-scale", String(st.textScale));
  document.body.classList.toggle("high-contrast", st.highContrast);
  document.body.classList.toggle("reduced-motion", st.reducedMotion);
  view.setAccessibility(st.reducedMotion, st.reduceFlashing);
  view.setManualScale(st.resolution);
  view.setAdaptive(st.adaptive);
  setIconStyle(st.icons);
});
settingsSheet.getView = () => view.getView();
settingsSheet.onImported = (v) => {
  view.setView(v);
  saveNow();
};
hud.addSideButton("set.open", () => settingsSheet.toggle(), "open-settings");
settingsSheet.extra.push(() => {
  const sec = el("section", { id: "utilities-settings" });
  sec.append(el("h2", {}, t("net.title")));
  for (const mode of ["simple", "detailed"] as const) {
    const lab = el("label", { class: "check" });
    const r = el("input", { type: "radio", name: "net-mode", value: mode, id: `net-${mode}` }) as HTMLInputElement;
    r.checked = game.networks.mode === mode;
    r.addEventListener("change", () => {
      game.setNetworkMode(mode);
      saveNow();
    });
    lab.append(r, el("span", {}, t(mode === "simple" ? "net.simple" : "net.detailed")));
    sec.append(lab);
  }
  sec.append(el("div", { class: "note" }, t("net.note")));
  return sec;
});
settingsSheet.extra.push(
  slotsSection(game, () => view.getView(), (v) => {
    view.setView(v);
    saveNow();
  }),
  generatorSection(game, () => {
    saveNow();
    const t0 = game.city.myHouse ?? [...game.city.buildings.values()][0];
    if (t0) view.focus(t0.x, t0.z, 80);
    settingsSheet.refresh();
  }),
);
const lifePanel = new LifePanel(game);
const homeRoom = new HomeRoom(game);
lifePanel.onOpenHome = () => {
  lifePanel.toggle(false);
  homeRoom.toggle(true);
};
hud.addSideButton("life.open", () => lifePanel.toggle(), "open-life");
const undoButton = hud.addSideButton("undo", () => game.undo(), "undo");
const redoButton = hud.addSideButton("redo", () => game.redo(), "redo");
input.onToolChange = (tool) => {
  hud.setTool(tool);
  // Zones are shown while a zone tool is in hand, then the chosen overlay comes back.
  const mode = tool.type === "zone" ? "zones" : chosenOverlay;
  view.overlay.setMode(mode);
  hud.setOverlay(mode);
};
input.onRotationText = (text) => hud.setRotation(text);
const setWalk = (on: boolean) => {
  if (on === game.player.active) return;
  if (on) {
    const t = view.getView().target;
    game.player.enter(t[0], t[2]);
    if (!game.player.active) return;
  } else game.player.exit();
  view.setWalking(game.player.active);
  walkButton.classList.toggle("on", game.player.active);
  game.message = { ok: true, message: game.player.active ? "Walking. WASD to move, Shift to run, Space to interact, drag or Q/E to look around, G or Esc to stop." : "Back to the map." };
};
const walkButton = hud.addSideButton("walk.open", () => setWalk(!game.player.active), "walk");
const walkPrompt = document.createElement("div");
walkPrompt.id = "walk-prompt";
walkPrompt.setAttribute("role", "status");
document.body.append(walkPrompt);
let promptText = "";
/** The Space prompt while walking: what is here, treasure hints, shift and delivery progress. */
function updateWalkPrompt(): void {
  let text = "";
  if (game.player.active) {
    const A = game.activities;
    const p = game.player;
    const a = A.actionAt(p.x, p.z, game.clock.hour, game.clock.day);
    const parts: string[] = [];
    const tr = game.civics.troubleNear(p.x, p.z);
    if (tr) parts.push(t("act.help", { what: t(`troubleShort.${tr.kind}` as StringKey) }));
    if (a && !tr) {
      const b = "building" in a ? game.city.buildings.get(a.building) : undefined;
      const vars: Record<string, string> = {};
      if (a.type === "animal" && a.spot.species) vars.species = t(`sp.${a.spot.species}` as StringKey);
      if (b) vars.kind = kindName(b.kind);
      if (a.type === "deliveryEnd" && A.delivery) vars.name = A.delivery.resident;
      parts.push(t((a.type === "stall" ? `act.stall.${a.stall.kind}` : `act.${a.type}`) as StringKey, vars));
    }
    const hint = A.treasureHint(p.x, p.z);
    if (hint) parts.push(t(hint === "hot" ? "act.hot" : "act.warm"));
    if (A.shift) parts.push(t("act.working", { pct: Math.round(A.shift.hours * 100) }));
    if (A.delivery && a?.type !== "deliveryEnd") parts.push(t("act.delivering", { name: A.delivery.resident }));
    text = parts.join(" · ");
  }
  if (text !== promptText) {
    promptText = text;
    walkPrompt.textContent = text;
    walkPrompt.style.display = text ? "block" : "none";
  }
  for (const id of game.activities.takeNews()) game.message = { ok: true, message: t("ach.unlocked", { name: t(`ach.${id}` as StringKey) }) };
}
const scenarios = new ScenarioSheet(game);
hud.addSideButton("sc.open", () => scenarios.toggle(), "open-scenarios");
scenarios.onStarted = () => saveNow();
const townHall = new TownHall(game);
const hallButton = hud.addSideButton("hall.open", () => {
  townHall.toggle();
  tutorial.opened.add("hall");
}, "open-townhall");
// Town radio: one line at a time along the bottom left, every 9 seconds; off with the 📻 button (remembered).
const radio = document.createElement("div");
radio.id = "radio";
radio.setAttribute("role", "status");
radio.setAttribute("aria-live", "off");
document.body.append(radio);
let radioOn = true;
try {
  radioOn = localStorage.getItem("tiny-city.radio") !== "off";
} catch {
  // Storage blocked: on.
}
const radioButton = hud.addSideButton("radio.toggle", () => {
  radioOn = !radioOn;
  radioTimer = 0;
  try {
    localStorage.setItem("tiny-city.radio", radioOn ? "on" : "off");
  } catch {
    // Not important.
  }
}, "radio-toggle");
let radioTimer = 0;
let radioIndex = 0;
/** Phase 5, AH: the in-game time the radio last spoke at; a jump of the clock re-reads it at once. */
let radioClock = 0;
function updateTownLife(dt: number): void {
  radioTimer -= dt;
  const now = game.clock.day * 24 + game.clock.hour;
  // A jump (time slider, Night/Dawn/Day/Dusk, a date change) moves the clock further than 20× can in a frame:
  // the greeting would otherwise name the old hour for up to 9 s (phase 4 known issue 6).
  // At 20× a frame moves the clock well under half an hour, so anything more is a jump.
  if (Math.abs(now - radioClock) > 0.5) {
    // Straight to the greeting, which names the new hour.
    radioTimer = 0;
    radioIndex = 0;
  }
  radioClock = now;
  if (radioTimer <= 0) {
    radioTimer = 9;
    radioButton.classList.toggle("on", radioOn);
    const lines = radioOn ? radioLines(game) : [];
    radio.style.display = lines.length && !view.previewOn ? "block" : "none";
    if (lines.length) {
      const ln = lines[radioIndex++ % lines.length];
      const v = { ...(ln.vars ?? {}) };
      if (typeof v.place === "string") v.place = districtName(v.place);
      if (typeof v.event === "string") v.event = t(`event.${v.event}` as StringKey);
      radio.textContent = `${icon("📻")} ${t(ln.key as StringKey, v)}`;
    }
    const n = game.story.unread;
    hallButton.textContent = n ? `${t("hall.open")} (${n})` : t("hall.open");
  }
  for (const item of game.story.takeNews()) game.message = { ok: true, message: t(item.key as StringKey, item.vars) };
}
// ---- phase 3 I: minimap, photo mode, tours, sound, captions, tutorial, gamepad, touch layout ----
const minimap = new Minimap(game, view);
hud.addSideButton("map.toggle", () => minimap.toggle(), "minimap-toggle");
const photo = new PhotoMode(view.renderer.domElement);
photo.onShot = () => {
  game.activities.stats.photos++;
  game.message = { ok: true, message: t("photo.saved") };
};
hud.addSideButton("photo.open", () => photo.toggle(), "photo-open");
// Phase 5, AD: the "season" frame follows the day (a festival with stalls, the rainy season, else the season).
photo.seasonFrame = () => {
  const look = game.calendar.current;
  const festival = eventsOn(game.clock.dayOfYear).some((e) => FESTIVAL_FRAME_EVENTS.includes(e.id));
  return frameFor(look.season, look.tsuyu > 0.5, festival);
};
/** A caption set in the photo studio (phase 4, Y1); empty: the place and day. */
let photoCaption = "";
photo.caption = () => {
  if (photoCaption) return photoCaption;
  const tg = view.getView().target;
  return t("photo.caption", { place: districtName(game.city.districtName(Math.floor(tg[0]), Math.floor(tg[2]))), day: game.clock.day + 1 });
};
photo.viewCode = (message) => {
  const v = view.getView();
  return encodeShare("view", { map: game.city.seed, target: v.target, position: v.position, hour: Math.round(game.clock.hour * 4) / 4, message });
};
const packEditor = new PackEditor();
packEditor.onInstall = (json) => {
  const errs = installPack(json);
  if (!errs.length) applyPacks(game);
  return errs;
};
settingsSheet.onEditPack = (json) => {
  settingsSheet.toggle(false);
  packEditor.edit(json);
};
const tours = new Tours(game, view);
hud.addSideButton("tour.start", () => tours.start("tour"), "tour-start");
hud.addSideButton("tour.timelapse", () => tours.start("timelapse"), "timelapse-start");
const sound = new Soundscape(game, loadSound(), (k) => t(k as StringKey));
const soundButton = hud.addSideButton("sound.toggle", () => {
  sound.setOn(!sound.state.on);
  soundButton.classList.toggle("on", sound.state.on);
}, "sound-toggle");
soundButton.classList.toggle("on", sound.state.on);
settingsSheet.extra.push(() => {
  const sec = el("section", { id: "sound-settings" });
  sec.append(el("h2", {}, t("sound.title")));
  const vol = el("input", { type: "range", min: "0", max: "100", step: "5", value: String(Math.round(sound.state.volume * 100)), "aria-label": t("sound.volume") }) as HTMLInputElement;
  vol.addEventListener("input", () => {
    sound.state.volume = Number(vol.value) / 100;
    sound.setOn(sound.state.on);
  });
  const lab = el("label", { class: "kv" });
  lab.append(el("span", {}, t("sound.volume")), vol);
  // Category volumes (phase 4, L5).
  const cats = el("div", { id: "sound-categories" });
  for (const c of CATEGORIES) {
    const row = el("label", { class: "kv" });
    const r = el("input", { type: "range", min: "0", max: "100", step: "5", id: `sound-${c}`, value: String(Math.round(sound.state[c] * 100)), "aria-label": t(`sound.cat.${c}` as StringKey) }) as HTMLInputElement;
    r.addEventListener("input", () => sound.setCategory(c, Number(r.value) / 100));
    row.append(el("span", {}, t(`sound.cat.${c}` as StringKey)), r);
    cats.append(row);
  }
  const cc = el("label", { class: "check" });
  const box = el("input", { type: "checkbox", id: "captions-box" }) as HTMLInputElement;
  box.checked = sound.state.captions;
  box.addEventListener("change", () => {
    sound.state.captions = box.checked;
    sound.save();
  });
  cc.append(box, el("span", {}, t("sound.captions")));
  const tut = el("button", { id: "tutorial-restart" }, t("tut.restart"));
  tut.addEventListener("click", () => {
    settingsSheet.toggle(false);
    tutorial.start(true);
  });
  // Phase 5, AF: the guided tour again.
  const tourAgain = el("button", { id: "tour-replay" }, t("tour.replay"));
  tourAgain.addEventListener("click", () => {
    settingsSheet.toggle(false);
    tour.start();
  });
  sec.append(lab, cats, cc, el("div", { class: "note" }, t("sound.note")), el("div", { class: "note" }, t("sound.unheard")), tut, tourAgain, el("div", { class: "note" }, t("keys.help")));
  return sec;
});
const tutorial = new Tutorial(game);
const tour = new GuidedTour();
hud.addSideButton("tour.open", () => tour.start(), "open-tour");
// The map for screen readers: a focusable, named view with a description kept up to date, and what is under the
// keyboard cursor said as it moves (Shift + arrows).
const mapCanvas = view.renderer.domElement;
mapCanvas.setAttribute("tabindex", "0");
mapCanvas.setAttribute("role", "application");
mapCanvas.setAttribute("aria-describedby", "view-summary");
const viewSummary = el("div", { id: "view-summary", class: "sr-only" });
const cursorLive = el("div", { id: "cursor-live", class: "sr-only", role: "status", "aria-live": "polite" });
document.body.append(viewSummary, cursorLive);
const describeTile = (x: number, z: number): string => {
  const c = game.city;
  if (!c.inBounds(x, z)) return "";
  const i = c.index(x, z);
  const b = c.buildingAt(x, z);
  const what = b ? kindName(b.kind) : c.roads[i] ? t("a11y.road") : c.ways[i] === 1 ? t("a11y.path") : c.ways[i] ? t("a11y.rail") : isWater(c.terrain.tiles[i]) ? t("a11y.water") : c.trees[i] ? t("a11y.tree") : c.zones[i] ? t(`a11y.zone${c.zones[i]}` as StringKey) : t("a11y.ground");
  return t("a11y.tile", { x, z, what, place: districtName(c.districtName(x, z)) });
};
input.onCursor = (x, z) => (cursorLive.textContent = describeTile(x, z));
let summaryTimer = 0;
const updateSummary = (dt: number) => {
  summaryTimer -= dt;
  if (summaryTimer > 0) return;
  summaryTimer = 2;
  mapCanvas.setAttribute("aria-label", t("a11y.map"));
  const tg = view.controls.target;
  const place = districtName(game.city.districtName(Math.floor(tg.x), Math.floor(tg.z)));
  viewSummary.textContent = t("a11y.summary", { place, time: game.clock.label(), day: game.clock.day + 1, weather: t(`weather.${game.calendar.current.weather}` as StringKey), pop: game.sim.population });
};
// Phase 5, AF: key bindings. The renderer reads the held camera keys; the HUD shows each tool's key.
keys.listeners.push(() => {
  for (const a of HELD_ACTIONS) (view.heldKeys as Record<string, string>)[a] = heldKey(keys.map[a]);
  hud.setToolKeys((id) => keys.map[`tool:${id}`] ?? "");
});
setKeys(loadKeys());
/** The name of an action in the player's language. */
const actionName = (a: KeyAction): string => (a.startsWith("tool:") ? t(PALETTE.flatMap((g) => g.buttons).find((b) => `tool:${b.id}` === a)!.label) : t(`keys.a.${a}` as StringKey));
settingsSheet.extra.push(() => {
  const sec = el("section", { id: "key-settings" });
  sec.append(el("h2", {}, t("keys.title")), el("div", { class: "note" }, t("keys.note")));
  // The last message is kept across re-renders (a change re-renders Settings).
  const status = el("div", { class: "note", id: "key-status", role: "status", "aria-live": "polite" }, keyMessage);
  const say = (m: string) => {
    keyMessage = m;
    status.textContent = m;
  };
  let waiting: { action: KeyAction; button: HTMLButtonElement } | null = null;
  const arm = (on: boolean) => {
    keyCapturing = on;
    if (on) window.addEventListener("keydown", capture, true);
    else window.removeEventListener("keydown", capture, true);
  };
  const show = () => {
    const c = keyConflicts(keys.map);
    if (c.length) say(t("keys.conflict", { list: c.map((g) => g.map(actionName).join(" + ")).join("; ") }));
  };
  const capture = (e: KeyboardEvent) => {
    if (!waiting) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const w = waiting;
    if (e.key === "Escape") {
      waiting = null;
      arm(false);
      w.button.textContent = keys.map[w.action] || t("keys.none");
      say(t("keys.cancelled"));
      return;
    }
    const combo = comboOf(e);
    if (combo === null || /^(Shift|Control|Alt|Meta)$/.test(e.key)) return;
    const r = assign(keys.map, w.action, combo);
    if (!r.ok) {
      say(t(r.reason === "shift" ? "keys.noShift" : "keys.reserved", { key: r.reason === "shift" ? combo.replace(/^Shift\+/, "") : combo }));
      return;
    }
    waiting = null;
    arm(false);
    setKeys(r.map);
    saveKeys(r.map);
    say(r.swapped ? t("keys.swapped", { action: actionName(w.action), key: combo, other: actionName(r.swapped), otherKey: r.map[r.swapped] || t("keys.none") }) : t("keys.set", { action: actionName(w.action), key: combo }));
    settingsSheet.refresh();
  };
  const list = el("div", { id: "key-list" });
  for (const a of KEY_ACTIONS) {
    const row = el("div", { class: "kv" });
    const b = el("button", { id: `key-${a.replace(":", "-")}`, "aria-label": t("keys.change", { action: actionName(a), key: keys.map[a] || t("keys.none") }) }, keys.map[a] || t("keys.none"));
    b.addEventListener("click", () => {
      if (waiting) arm(false);
      waiting = { action: a, button: b };
      b.textContent = t("keys.press");
      say(t("keys.pressFor", { action: actionName(a) }));
      arm(true);
    });
    row.append(el("span", {}, actionName(a)), b);
    list.append(row);
  }
  const reset = el("button", { id: "key-reset" }, t("keys.reset"));
  reset.addEventListener("click", () => {
    setKeys({ ...DEFAULT_KEYS });
    saveKeys(keys.map);
    settingsSheet.refresh();
  });
  sec.append(status, list, reset, el("div", { class: "note" }, t("keys.fixed")));
  show();
  return sec;
});
const pad = new GamepadInput(game, view, {
  clickCentre: () => {
    const r = view.renderer.domElement.getBoundingClientRect();
    input.clickAt(r.left + r.width / 2, r.top + r.height / 2);
  },
  cancel: () => (game.player.active ? setWalk(false) : input.back()),
  toggleWalk: () => setWalk(!game.player.active),
  interact: () => game.interact(),
  photo: () => photo.toggle(),
  places: () => places.toggle(),
});
// Controller settings (phase 4, L6): buttons, dead zone, swap sticks, inverted look.
settingsSheet.extra.push(() => {
  const b = pad.bindings;
  const sec = el("section", { id: "pad-settings" });
  sec.append(el("h2", {}, t("pad.title")));
  const save = () => {
    saveBindings(b);
    warn.textContent = conflicts(b).length ? t("pad.conflict", { list: conflicts(b).map((a) => t(`pad.action.${a}` as StringKey)).join(", ") }) : "";
  };
  const deadRow = el("label", { class: "kv" });
  const dead = el("select", { id: "pad-dead" }) as HTMLSelectElement;
  for (const v of [0.1, 0.15, 0.18, 0.25, 0.32]) dead.append(el("option", { value: String(v) }, `${Math.round(v * 100)}%`));
  dead.value = String(b.dead);
  dead.addEventListener("change", () => {
    b.dead = Number(dead.value);
    save();
  });
  deadRow.append(el("span", {}, t("pad.dead")), dead);
  sec.append(deadRow);
  for (const [key, field] of [["pad.invertY", "invertY"], ["pad.swap", "swapSticks"]] as const) {
    const lab = el("label", { class: "check" });
    const box = el("input", { type: "checkbox", id: `pad-${field}` }) as HTMLInputElement;
    box.checked = b[field];
    box.addEventListener("change", () => {
      b[field] = box.checked;
      save();
    });
    lab.append(box, el("span", {}, t(key)));
    sec.append(lab);
  }
  for (const a of PAD_ACTIONS) {
    const row = el("label", { class: "kv" });
    const sel = el("select", { id: `pad-${a}` }) as HTMLSelectElement;
    BUTTON_NAMES.forEach((n, i) => sel.append(el("option", { value: String(i) }, n)));
    sel.value = String(b.buttons[a]);
    sel.addEventListener("change", () => {
      b.buttons[a] = Number(sel.value);
      save();
    });
    row.append(el("span", {}, t(`pad.action.${a}` as StringKey)), sel);
    sec.append(row);
  }
  const warn = el("div", { class: "note bad", id: "pad-conflict" });
  const reset = el("button", { id: "pad-reset" }, t("pad.reset"));
  reset.addEventListener("click", () => {
    pad.bindings = parseBindings({});
    saveBindings(pad.bindings);
    settingsSheet.toggle(false);
    settingsSheet.toggle(true);
  });
  sec.append(warn, reset, el("div", { class: "note" }, t("pad.untested")), el("div", { class: "note" }, t("touch.untested")));
  save();
  return sec;
});
// Touch: a one-time help chip with the gestures.
function touchHelp(): void {
  if (localStorage.getItem("tiny-city.touchHelp") === "done") return;
  const chip = el("div", { id: "touch-help", role: "note" });
  const ok = el("button", { id: "touch-help-ok" }, t("touch.gotIt"));
  const text = el("span", {}, t("touch.help"));
  ok.addEventListener("click", () => {
    chip.remove();
    try {
      localStorage.setItem("tiny-city.touchHelp", "done");
    } catch {
      // Not important.
    }
  });
  chip.append(text, ok);
  document.body.append(chip);
}
// Touch and small screens: one button folds the side panels away.
const fold = el("button", { id: "panels-toggle", "aria-label": t("ui.panels") }, icon("☰"));
fold.addEventListener("click", () => document.body.classList.toggle("panels-hidden"));
// Phones start with the panels folded away, so the city is visible (phase 4, L6).
if (innerWidth <= 600) document.body.classList.add("panels-hidden");
document.body.append(fold);
if (matchMedia?.("(pointer: coarse)").matches) {
  document.body.classList.add("touch");
  touchHelp();
}
const places = new PlacesSheet(game, view);
// Transit lines (phase 4, S).
const transitSheet = new TransitSheet(game);
transitSheet.selectTool = (tool) => {
  input.setTool(tool);
  hud.setTool(tool);
};
transitSheet.onOpen = (on) => (view.transitLayer.showRoutes = on);
input.onRouteChanged = () => transitSheet.refresh();
hud.addSideButton("transit.open", () => transitSheet.toggle(), "open-transit");
// Region view (phase 4, R).
const regionSheet = new RegionSheet(game);
hud.addSideButton("region.open", () => regionSheet.toggle(), "open-region");
const climateSheet = new ClimateSheet(game);
hud.addSideButton("climate.open", () => climateSheet.toggle(), "open-climate");
const cultureSheet = new CultureSheet(game);
hud.addSideButton("culture.open", () => cultureSheet.toggle(), "open-culture");
const mediaSheet = new MediaSheet(game);
hud.addSideButton("media.open", () => mediaSheet.toggle(), "open-media");
const councilSheet = new CouncilSheet(game);
hud.addSideButton("council.open", () => councilSheet.toggle(), "open-council");
const creatorSheet = new CreatorSheet(game);
creatorSheet.onPaint = (look) => {
  const tool = { type: "look" as const, look };
  input.setTool(tool);
  hud.setTool(tool);
  game.message = { ok: true, message: look ? "Click homes, shops or offices to give them the look. Esc to stop." : "Click a building to give it back its usual look. Esc to stop." };
};
creatorSheet.onPhoto = (caption, frame) => {
  photoCaption = caption;
  if (!photo.active) photo.toggle();
  photo.setFrame(frame);
};
game.onScenarioEnd = (o) => {
  if (o === "won") CreatorSheet.chapterWon();
  // The Journeys campaign (phase 5, AB): stars, best score, the next chapter and a keepsake.
  const a = game.scenario.active;
  const gift = a ? journeysResult(a.scenario.key, o === "won", a.result?.stars ?? 0, a.result?.score ?? 0) : null;
  if (gift) game.life.give(gift);
};
hud.addSideButton("creator.open", () => creatorSheet.toggle(), "open-creator");
const statsSheet = new StatsSheet(game);
hud.addSideButton("stats.open", () => statsSheet.toggle(), "open-stats");
// Follow a resident (phase 5, AC): the camera keeps them in the middle, with a tag that says who and where.
const followTag = document.createElement("div");
followTag.id = "follow-tag";
followTag.className = "panel";
followTag.setAttribute("role", "status");
followTag.style.display = "none";
const followText = document.createElement("span");
const followStop = document.createElement("button");
followTag.append(followText, followStop);
document.body.append(followTag);
let followId = 0;
function stopFollowing(): void {
  followId = 0;
  view.followTarget = null;
  followTag.style.display = "none";
}
followStop.addEventListener("click", stopFollowing);
lifePanel.onFollow = (id) => {
  followId = id;
  view.followTarget = () => (followId ? game.residentPosition(followId) : null);
  lifePanel.toggle(false);
  followTag.style.display = "flex";
};
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && followId && !document.querySelector(".sheet[style*='flex']")) stopFollowing();
});
function updateFollowTag(): void {
  if (!followId) return;
  const r = game.life.residents.find((p) => p.id === followId);
  const pos = game.residentPosition(followId);
  if (!r || !pos) return stopFollowing();
  followText.textContent = t("folk.followingNow", { name: r.name, now: t(`life.now.${pos.now}` as StringKey) });
  followStop.textContent = t("folk.stopFollow");
  const sp = view.toScreen(pos.x, game.city.surfaceY(pos.x, pos.z) + 1.5, pos.z);
  followTag.style.left = `${Math.round(sp.x)}px`;
  followTag.style.top = `${Math.round(sp.y)}px`;
}
const journalSheet = new JournalSheet(game);
hud.addSideButton("journal.open", () => journalSheet.toggle(), "open-journal");
// Phase 6, AI: the city's history, and "on this day" each morning.
const historySheet = new HistorySheet(game, journalSheet);
hud.addSideButton("history.open", () => historySheet.toggle(), "open-history");
// Phase 6, AJ: neighbourhoods.
const hoodSheet = new HoodSheet(game);
hud.addSideButton("hood.open", () => hoodSheet.toggle(), "open-hoods");
// Phase 6, AK: my life (player life 2).
const lifestyleSheet = new LifestyleSheet(game);
hud.addSideButton("lifestyle.open", () => lifestyleSheet.toggle(), "open-mylife");
// Phase 6, AN: high streets.
const commerceSheet = new CommerceSheet(game);
hud.addSideButton("commerce.open", () => commerceSheet.toggle(), "open-commerce");
let memoryDay = -1;
const showMemory = () => {
  if (game.clock.day === memoryDay || game.clock.hour < 7) return;
  memoryDay = game.clock.day;
  const m = historySheet.memoryText(game.clock.day);
  if (m) game.message = { ok: true, message: m };
};
hud.addSideButton("places.open", () => places.toggle(), "open-places");
window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
  // Phase 5, AF: these keys come from Settings → Keys (keymap.ts); Esc, Space while walking and Alt+digits stay.
  const action = actionFor(keys.map, comboOf(e));
  const free = !view.previewOn;
  if (e.altKey && !e.ctrlKey && /^Digit[1-9]$/.test(e.code)) {
    if (places.jump(Number(e.code.slice(5)) - 1)) e.preventDefault();
  } else if (e.key === "Escape" && photo.active) {
    photo.toggle(false);
  } else if (e.key === "Escape" && game.player.active) {
    setWalk(false);
  } else if (e.key === " " && game.player.active) {
    e.preventDefault();
    game.interact();
  } else if (action === "minimap" && free) {
    minimap.toggle();
  } else if (action === "photo" && free) {
    e.preventDefault();
    photo.toggle();
  } else if (action === "walk" && free) {
    setWalk(!game.player.active);
  } else if (action === "places" && free) {
    e.preventDefault();
    places.toggle();
  } else if (action === "pause" && !(e.target instanceof HTMLButtonElement)) {
    // Pause, and back to the speed it had.
    e.preventDefault();
    if (game.clock.speedIndex > 0) {
      resumeSpeed = game.clock.speedIndex;
      game.setClockSpeed(0);
    } else game.setClockSpeed(resumeSpeed || 1);
  }
});
let resumeSpeed = 1;
/** True while Settings → Keys waits for a key (the global Escape handler then leaves Escape to it). */
let keyCapturing = false;
let keyMessage = "";
const library = new BlueprintLibrary();
library.onUse = (bp) => input.useBlueprint(bp);
input.onOpenLibrary = () => library.toggle();
input.onSaveBlueprint = (bp) => {
  game.message = library.add(bp);
};
// Phase 5, AE: the district-kit editor (from the library or the creator studio) and the building customiser.
const kitEditor = new KitEditor();
library.onEdit = (bp, index) => kitEditor.edit(bp, index);
kitEditor.onSave = (bp, index) => library.put(index, bp);
kitEditor.onUse = (bp) => input.useBlueprint(bp);
creatorSheet.onKitEditor = () => kitEditor.edit(null);
const customiser = new Customiser(game);
const customiseTool = () => {
  const tool = { type: "customise" as const };
  input.setTool(tool);
  hud.setTool(tool);
  game.message = { ok: true, message: "Click a home, shop or office to customise it. Esc to stop." };
};
creatorSheet.onCustomise = customiseTool;
input.onCustomise = (x, z) => void customiser.openAt(x, z);
hud.setTool(input.tool);
view.setPreviewDayShadows(dayShadows);
hud.setDayShadows(dayShadows);
let cityStyle: "anime" | "classic" = "anime";
try {
  if (localStorage.getItem(STYLE_KEY) === "classic") cityStyle = "classic";
} catch {
  // Storage blocked: anime.
}
view.setStyle(cityStyle);
hud.setCityStyle(cityStyle === "anime");

const quality = readQuality();
game.setQuality(quality);
view.setQuality(quality);
hud.setQuality(quality);

// Load the saved city if there is one.
try {
  if (pendingScenario) {
    game.startScenario(pendingScenario);
    saveNow();
  } else if (ngPlus) {
    game.applyCarry(ngPlus.carry);
    game.message = { ok: true, message: "New Game Plus: a fresh town, with your own life carried over." };
    saveNow();
  } else if (pendingGen) {
    game.generateCity(pendingGen.seed, pendingGen.opts);
    saveNow();
  } else if (localStorage.getItem("tiny-city.save")) {
    const r = game.loadWithRecovery(localStorage);
    if (r.ok) view.setView(r.view);
  } else {
    game.message = { ok: true, message: "Welcome! Pick a tool on the left, or press Auto-grow to see a whole city." };
    // Phase 5, AF: a new player gets the guided tour first, then the tutorial checklist.
    if (tutorial.isNew && GuidedTour.due()) tour.start(() => tutorial.start());
    else tutorial.start();
  }
} catch {
  game.message = { ok: false, message: "This browser blocks storage, so the city cannot be saved." };
}
savedStamp = game.changeStamp;

window.addEventListener("pagehide", () => saveNow());

let last = performance.now();
let viewSaveTimer = 0;
// Escape closes the sheet on top even when the focus is on the map (phase 4, P: before, only a sheet with focus
// inside it closed). The newest visible sheet is closed through its own close button; the tool is left alone.
window.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || e.defaultPrevented || keyCapturing) return;
  // A confirmation box above the sheet takes the key itself.
  if (document.getElementById("modal")?.style.display === "flex") return;
  const open = [...document.querySelectorAll<HTMLElement>(".sheet")].filter((s) => s.style.display !== "none" && s.getClientRects().length > 0);
  if (!open.length) return;
  const top = open.sort((a, b) => Number(getComputedStyle(b).zIndex || 0) - Number(getComputedStyle(a).zIndex || 0))[0];
  const close = top.querySelector<HTMLButtonElement>(".sheet-head button:last-child");
  if (!close) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  close.click();
}, true);

let firstFrame = true;
function frame(now: number): void {
  if (firstFrame) {
    firstFrame = false;
    // Startup profile (phase 4, O): page start -> set-up done -> first frame drawn.
    performance.mark("tc-first-frame");
  }
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  const simStart = performance.now();
  if (game.player.active) {
    const w = view.walkInput();
    game.player.move(w.x, w.z, dt, w.run);
  }
  game.update(dt);
  game.simMs = game.simMs * 0.9 + (performance.now() - simStart) * 0.1;
  input.update();
  updateWalkPrompt();
  view.render(dt);
  photo.afterRender();
  labels.update();
  // The advisor's top tip, refreshed every two seconds of real time (it scans the zones).
  if (now - tipAt > 2000) {
    tipAt = now;
    const top = advise(game, 1)[0];
    hud.tip = top ? t(top.key as StringKey, top.vars) : "";
  }
  hud.update(game, view.perf, { trees: view.treeCount, roadChunks: view.roadChunks });
  dashboard.update(dt);
  settingsSheet.update(dt);
  lifePanel.update(dt);
  homeRoom.update(dt);
  scenarios.update(dt);
  townHall.update(dt);
  regionSheet.update(dt);
  climateSheet.update(dt);
  cultureSheet.update(dt);
  mediaSheet.update(dt);
  councilSheet.update(dt);
  updateFollowTag();
  transitSheet.update(dt);
  updateTownLife(dt);
  minimap.update(dt);
  tours.update(dt);
  pad.update(dt);
  tutorial.update();
  updateSummary(dt);
  showMemory();
  sound.update(dt, view.viewDistance, game.player.active);
  undoButton.disabled = !game.canUndo;
  redoButton.disabled = !game.canRedo;

  // Autosave shortly after the last change (not on every auto-grow step), and the camera every 15 s.
  if (game.changeStamp !== savedStamp) {
    if (saveTimer < 0) saveTimer = AUTOSAVE_DELAY;
    saveTimer -= dt;
    if (saveTimer <= 0 && !game.autoGrowing) {
      saveNow();
      saveTimer = -1;
    }
  }
  // The camera every 15 s, only when it moved since the last save (phase 4, O: an idle city no longer rewrites
  // its whole save every 15 s).
  viewSaveTimer += dt;
  if (viewSaveTimer > 15) {
    viewSaveTimer = 0;
    const v = JSON.stringify(view.getView());
    if (v !== lastSavedView) saveNow();
  }
  requestAnimationFrame(frame);
}
let tipAt = -Infinity;
performance.mark("tc-ready");
requestAnimationFrame(frame);

if (import.meta.env.DEV) {
  void import("./dev-tools").then((m) => m.installDevTools(game, view, input, { tours, sound, transit: transitSheet, photo }));
}
