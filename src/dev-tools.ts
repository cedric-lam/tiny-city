// Dev server only (not in the production build): `tc` in the browser console, also used by scripted checks.
import type { Game } from "./game/game";
import type { CityRenderer } from "./render/city-renderer";
import type { BoardInput } from "./ui/board-input";
import type { Soundscape } from "./ui/audio";
import type { Tours } from "./ui/tours";
import type { TransitSheet } from "./ui/transit-sheet";
import type { PhotoMode } from "./ui/photo-mode";

export function installDevTools(game: Game, view: CityRenderer, input: BoardInput, extra: { tours: Tours; sound: Soundscape; transit: TransitSheet; photo: PhotoMode }): void {
  const tc = {
    game,
    view,
    input,
    tours: extra.tours,
    sound: extra.sound,
    transit: extra.transit,
    photo: extra.photo,
    /** Screen position of the centre of a tile. */
    tileScreen(x: number, z: number) {
      return view.toScreen(x + 0.5, 0, z + 0.5);
    },
    /** Look at a tile from a given distance (and optional polar angle in degrees). */
    look(x: number, z: number, distance = 30, polarDeg = 50, azimuthDeg = 35) {
      const p = (polarDeg * Math.PI) / 180;
      const a = (azimuthDeg * Math.PI) / 180;
      view.controls.target.set(x, 0, z);
      view.camera.position.set(x + Math.sin(p) * Math.sin(a) * distance, Math.cos(p) * distance, z + Math.sin(p) * Math.cos(a) * distance);
      view.controls.update();
    },
    /** Run auto-grow to the end straight away. */
    grow(maxSteps = 4000) {
      if (!game.autoGrowing) game.toggleAutoGrow();
      let n = 0;
      while (game.autoGrowing && n++ < maxSteps) game.update(0.05);
      return game.city.stats();
    },
    preview(on = true) {
      if (view.previewOn !== on) (document.getElementById("anime-preview") as HTMLButtonElement).click();
    },
    hour(h: number) {
      game.clock.setHour(h);
    },
    perf() {
      return { ...view.perf, trees: view.treeCount, roadChunks: view.roadChunks, agents: game.traffic.agents.length };
    },
    models() {
      return view.modelTriangles();
    },
    help() {
      return "tc.look(x,z,dist,polar,azimuth), tc.tileScreen(x,z), tc.grow(), tc.hour(h), tc.perf(), tc.models(), tc.game, tc.view";
    },
  };
  (window as unknown as { tc: typeof tc }).tc = tc;
}
