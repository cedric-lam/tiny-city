# Structure and rules

```
src/
  main.ts            Wiring: Game, CityRenderer, Hud, BoardInput, Labels; frame loop; autosave
  dev-tools.ts       Dev server only: window.tc (look, tileScreen, grow, hour, perf, models)
  game/              Pure logic. No DOM, no Three.js, no Math.random, driven by dt.
    config.ts        Map size, seed, clock, agent caps, traffic speeds, auto-grow, save key
    rng.ts noise.ts  Seeded random numbers and value noise
    terrain.ts       Generated map: tile kinds, heights per tile corner, districts, start forests
    districts.ts     District names, centres and auto-grow themes
    catalog.ts       Building kinds, footprints, residents, my-house levels
    city.ts          City state and all placement rules (buildings, roads, bridges, trees, remove, bulldoze, my house)
    autogrow.ts      Road lattice and block filling, using only City's public methods
    traffic.ts       Cars and walkers moving on smooth curves tile by tile
    clock.ts         Time of day, night amount, share of lit windows
    save.ts          Save format v2 (run-length encoded layers, per-system ext blocks), validation, migration from v1
    sim.ts           City simulation: coverage, land value, pollution, noise, happiness, population, jobs, demand, budget, policies, milestones, incidents, news
    calendar.ts      Calendar, seasons, daily weather, yearly events
    life.ts          Player life: wallet, bank, loan, shop, bag, home decoration, outfits, fishing, museum, neighbours, daily goals
    content-pack.ts  JSON content-pack validator (data only)
    game.ts          Game: city + clock + traffic + auto-grow, player actions, save/load
  render/            Three.js view. Reads game state, never changes it.
    city-renderer.ts Scene, camera, MapControls, keyboard camera, layers, picking, perf numbers
    night-material.ts Shared Lambert material patched for procedural windows and night glow
    shape.ts         Builds vertex-coloured geometry from boxes, roofs, cylinders, balls
    models.ts        Every building model, near and far (LOD) versions
    lod-instances.ts Near/far InstancedMesh pair with per-instance frustum and distance sorting
    anime/           Anime look: the full city (anime-city.ts, city-models.ts, weather-fx.ts), the shared light (atmosphere.ts) and the prototype district (anime-preview.ts, 🌸 button)
      config.ts        Light keyframes by hour, outline, saturation, district size, preview camera, preview shadow budget
      toon.ts          Cel-shaded material (cel shadows, eased toon bands, day softening, noise-free shadow filter, two-map shadow cross-fade); ink-outline shell material
      signs.ts         Japanese sign text drawn on a canvas atlas with the system font
      props.ts         Houses, small apartments, shops, izakaya, konbini, park and shrine, poles, cherry trees; building detail (AC units, bands, antennas, tanks, entrances)
      landmarks.ts     Station and plaza, department store, office tower, TV tower, mansions, avenue trees/lamps, railway, train
      district.ts      Zoned street layout (main street, side streets, alley, avenue, railway), lots, poles and wires, merged into 16x16 chunks
      anime-preview.ts Scene, cumulus sky, ridgelines, field ground, lights following the clock, glow halos, trains, petals, stable shadows (sun lights smoothly; two shadow-only lights hold maps for neighbouring clock steps, cross-faded; re-centred by whole texels; held and faded over the after-sunset light swing, SHADOW_DUSK_HOLD), day-shadows fallback switch
    building-layer.ts tree-layer.ts traffic-layer.ts road-layer.ts terrain-mesh.ts sky.ts preview.ts textures.ts
  ui/                DOM: hud.ts, tools.ts (palette), board-input.ts (tools on the map), labels.ts, modal.ts, i18n.ts (all text, en / zh-Hant / ja), dashboard.ts, settings.ts, life-panel.ts
tests/game/          Vitest, logic only
```

## Hard rules

1. `src/game` never imports `three`, never touches `document`/`window`, never uses `Math.random` or the clock. Check: `grep -rE "from \"three\"|document\.|window\.|Math\.random\(" src/game` finds nothing.
2. Input changes the game only through `Game` methods; the view and HUD only read.
3. One tile = one world unit; the tile at (x, z) spans x..x+1, z..z+1. Buildable land is flat at y = 0, so picking intersects the plane y = 0.
4. Performance: every new visual must be instanced or merged per chunk. Report draw calls and triangles from the Performance panel each round.
