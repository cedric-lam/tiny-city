# Product: Tiny City

A large, relaxing 3D city builder in the browser (SimCity scale, Animal Crossing ease). The full brief is `.kiro/project-brief.md`; read it before every task. Do only the item Cedric names.

## Item 1 (foundation), what exists

| Area | What it does |
| --- | --- |
| Map | 256 x 256 tiles (one tile is about 10 m). Sea along the east and south, a bay, a river from the northern mountains to the bay, beaches, mountains on the north and west edges, forests. Same seed, same map (`WORLD_SEED`). |
| Districts | Downtown, Old Town, Riverside, Harbour, Greenhill, Market Quarter, Parkside, Maple Fields, Bayview. Names float over the map; auto-grow builds what suits each. |
| Build palette | Road, Bridge, House, Apartments, My house, Office tower, Clothing, Furniture, Appliances, Cafe, Bakery, Grocery, Bookshop, Bank, Museum, Park, Tree, Remove, Bulldoze. |
| Rules | Buildings go on empty grass only (trees are cleared). Roads on grass only; Bridge must cross water and runs straight. No money yet (item 2). |
| My house | One per city. Levels 1 to 4 (2x2 cottage to 5x5 manor). Expand grows right and down if there is room. Bulldoze never removes it; Remove asks first. |
| Day and night | Starts at 14:00 (Cedric asked for a daytime start). 24 real minutes per day at 1x; stop, 4x, 20x, a slider and Night/Dawn/Day/Dusk buttons. Warm lit windows, street lamps, car headlights. |
| Save | Autosave to localStorage about a second after each change, every 15 s for the camera, and when the tab closes. Save and Load buttons too. |
| Auto-grow | Grows a demo city outwards from Downtown (or from My house) to about 4,200 buildings, bridging the river. |
| Traffic | Walkers on pavements and cars (driving on the left) on roads, numbers follow residents and buildings, capped per quality level. |

## Out of scope until Cedric names the item

Money, bank, shopping, outfits, interiors, residents' personalities and chat, museum collections (item 2). Events, seasons, weather, rating, screenshot export (item 3). Do not add stubs for them.
