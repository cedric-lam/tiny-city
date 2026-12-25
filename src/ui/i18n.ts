// UI text in English, Traditional Chinese and Japanese. New UI must take its text from here (t(key)), never inline.
// Game messages are written in English by the logic layer (src/game has no UI); translateMessage() maps them to
// the current language with the MESSAGE_PATTERNS table and falls back to English for anything not listed.

export type Lang = "en" | "zh-Hant" | "ja";
export const LANGS: { id: Lang; label: string }[] = [
  { id: "en", label: "English" },
  { id: "zh-Hant", label: "繁體中文" },
  { id: "ja", label: "日本語" },
];

type Entry = Record<Lang, string>;

export const STRINGS = {
  // HUD sections
  "hud.time": { en: "Time", "zh-Hant": "時間", ja: "時間" },
  "hud.city": { en: "City", "zh-Hant": "城市", ja: "街" },
  "hud.quality": { en: "Quality", "zh-Hant": "畫質", ja: "画質" },
  "hud.performance": { en: "Performance", "zh-Hant": "效能", ja: "パフォーマンス" },
  "hud.myHouse": { en: "My house", "zh-Hant": "我的家", ja: "マイホーム" },
  "hud.settings": { en: "Settings", "zh-Hant": "設定", ja: "設定" },
  "hud.language": { en: "Language", "zh-Hant": "語言", ja: "言語" },
  "hud.timeOfDay": { en: "Time of day", "zh-Hant": "一天中的時間", ja: "時刻" },
  "hud.stop": { en: "Stop the clock", "zh-Hant": "暫停時間", ja: "時間を止める" },
  "hud.runs": { en: "Time runs {speed}", "zh-Hant": "時間以 {speed} 流逝", ja: "時間の速さ {speed}" },
  "hud.night": { en: "🌙 Night", "zh-Hant": "🌙 夜晚", ja: "🌙 夜" },
  "hud.dawn": { en: "🌅 Dawn", "zh-Hant": "🌅 黎明", ja: "🌅 夜明け" },
  "hud.day": { en: "☀ Day", "zh-Hant": "☀ 白天", ja: "☀ 昼" },
  "hud.dusk": { en: "🌆 Dusk", "zh-Hant": "🌆 黃昏", ja: "🌆 夕方" },
  "phase.night": { en: "night", "zh-Hant": "夜晚", ja: "夜" },
  "phase.dawn": { en: "dawn", "zh-Hant": "黎明", ja: "夜明け" },
  "phase.day": { en: "day", "zh-Hant": "白天", ja: "昼" },
  "phase.evening": { en: "evening", "zh-Hant": "傍晚", ja: "夕方" },
  "hud.autogrow": { en: "🌱 Auto-grow city", "zh-Hant": "🌱 自動建城", ja: "🌱 自動で街づくり" },
  "hud.autogrow.title": { en: "Grow a demo city: roads, blocks and buildings that suit each district", "zh-Hant": "自動建造示範城市：適合各區的道路、街區和建築", ja: "デモの街を自動で作ります：地区に合った道路・街区・建物" },
  "hud.save": { en: "💾 Save", "zh-Hant": "💾 儲存", ja: "💾 保存" },
  "hud.save.title": { en: "Save now (the city also saves itself after every change)", "zh-Hant": "立即儲存（每次改動後亦會自動儲存）", ja: "今すぐ保存（変更のたびに自動保存もされます）" },
  "hud.load": { en: "📂 Load", "zh-Hant": "📂 載入", ja: "📂 読込" },
  "hud.load.title": { en: "Go back to the last save", "zh-Hant": "回到上次儲存", ja: "最後の保存に戻る" },
  "hud.new": { en: "🧹 New", "zh-Hant": "🧹 新城市", ja: "🧹 新規" },
  "hud.new.title": { en: "Start again with empty land", "zh-Hant": "在空地上重新開始", ja: "更地からやり直す" },
  "hud.preview": { en: "🌸 Anime style preview", "zh-Hant": "🌸 動畫風格預覽", ja: "🌸 アニメ風プレビュー" },
  "hud.preview.title": { en: "Art-direction test: one prototype district in the anime style. Your city is not changed.", "zh-Hant": "美術測試：一個動畫風格的原型街區。你的城市不會改變。", ja: "美術テスト：アニメ風の試作地区です。あなたの街は変わりません。" },
  "hud.back": { en: "⬅ Back to my city", "zh-Hant": "⬅ 返回我的城市", ja: "⬅ 自分の街に戻る" },
  "hud.style.anime": { en: "🎨 City look: anime (new)", "zh-Hant": "🎨 城市外觀：動畫（新）", ja: "🎨 街の見た目：アニメ（新）" },
  "hud.style.classic": { en: "🎨 City look: classic (fallback)", "zh-Hant": "🎨 城市外觀：經典（後備）", ja: "🎨 街の見た目：クラシック（予備）" },
  "hud.style.title": { en: "Switch the whole city between the new anime look and the classic look. Your city and save are not changed.", "zh-Hant": "在新的動畫外觀和經典外觀之間切換。城市和存檔不會改變。", ja: "街全体をアニメ風とクラシックで切り替えます。街と保存データは変わりません。" },
  "hud.shadows.on": { en: "☀ Day shadows: on", "zh-Hant": "☀ 日間陰影：開", ja: "☀ 昼の影：オン" },
  "hud.shadows.off": { en: "☀ Day shadows: off (cel only)", "zh-Hant": "☀ 日間陰影：關（只有卡通明暗）", ja: "☀ 昼の影：オフ（セル陰影のみ）" },
  "hud.shadows.title": { en: "Anime look only. Off: no cast shadows by day, just the cel shade on walls facing away from the sun. Dusk is the same either way.", "zh-Hant": "只適用於動畫外觀。關：日間沒有投影，只保留背光牆面的卡通明暗。黃昏不受影響。", ja: "アニメ風のみ。オフ：昼は落ち影なし、日の当たらない壁のセル陰影だけ。夕方は同じです。" },
  "hud.expand": { en: "⬆ Expand", "zh-Hant": "⬆ 擴建", ja: "⬆ 増築" },
  "hud.expand.title": { en: "Grow your house and garden by one tile in each direction (right and down)", "zh-Hant": "房子和花園向右和向下各擴大一格", ja: "家と庭を右と下に1マスずつ広げます" },
  "hud.find": { en: "📍 Find", "zh-Hant": "📍 尋找", ja: "📍 探す" },
  "hud.low": { en: "Low", "zh-Hant": "低", ja: "低" },
  "hud.balanced": { en: "Balanced", "zh-Hant": "平衡", ja: "標準" },
  "hud.high": { en: "High", "zh-Hant": "高", ja: "高" },
  "hud.low.title": { en: "Fewer walkers and cars, lower resolution", "zh-Hant": "較少行人和汽車，較低解像度", ja: "歩行者と車を減らし、解像度を下げます" },
  "hud.balanced.title": { en: "Default", "zh-Hant": "預設", ja: "標準設定" },
  "hud.high.title": { en: "Shadows and sharper picture. Use if Balanced runs smoothly.", "zh-Hant": "陰影更多、畫面更清晰。平衡模式流暢時才使用。", ja: "影と高精細。標準で滑らかに動くときに。" },
  "hud.stats": { en: "{buildings} buildings · {residents} residents", "zh-Hant": "{buildings} 座建築 · {residents} 位居民", ja: "建物 {buildings} · 住民 {residents}" },
  "hud.stats2": { en: "{roads} road tiles · {bridges} bridge · {trees} trees", "zh-Hant": "{roads} 格道路 · {bridges} 格橋 · {trees} 棵樹", ja: "道路 {roads} · 橋 {bridges} · 木 {trees}" },
  "hud.perf": { en: "{fps} fps  cpu {cpu} ms\n{calls} draw calls\n{tris}k triangles\n{cars} cars · {walkers} walkers shown", "zh-Hant": "{fps} fps  CPU {cpu} 毫秒\n{calls} 次繪製\n{tris}k 三角形\n顯示 {cars} 輛車 · {walkers} 位行人", ja: "{fps} fps  CPU {cpu} ms\n描画 {calls} 回\n三角形 {tris}k\n車 {cars} · 歩行者 {walkers}" },
  "hud.prof": { en: "worst frame {worst} ms · shadow passes {shadow}\nsim {sim} ms · memory {mem}\npreset {preset} · resolution {res}%", "zh-Hant": "最慢一幀 {worst} 毫秒 · 陰影繪製 {shadow}\n模擬 {sim} 毫秒 · 記憶體 {mem}\n預設 {preset} · 解像度 {res}%", ja: "最遅フレーム {worst} ms · 影の描画 {shadow}\nシミュレーション {sim} ms · メモリ {mem}\nプリセット {preset} · 解像度 {res}%" },
  "hud.level": { en: "Level {level}: {name}", "zh-Hant": "第 {level} 級：{name}", ja: "レベル {level}：{name}" },
  "hud.notPlaced": { en: "Not placed yet. Pick ⭐ My house and click on empty land.", "zh-Hant": "尚未放置。選擇 ⭐ 我的家，再點擊空地。", ja: "まだ置いていません。⭐ マイホームを選んで空き地をクリック。" },
  "hud.rot": { en: "Facing: {dir} (R turns)", "zh-Hant": "朝向：{dir}（按 R 旋轉）", ja: "向き：{dir}（R で回転）" },

  // Palette
  "pal.roads": { en: "Roads", "zh-Hant": "道路", ja: "道路" },
  "pal.homes": { en: "Homes", "zh-Hant": "住宅", ja: "住まい" },
  "pal.work": { en: "Work", "zh-Hant": "工作", ja: "仕事" },
  "pal.shops": { en: "Shops", "zh-Hant": "商店", ja: "お店" },
  "pal.civic": { en: "Civic", "zh-Hant": "公共", ja: "公共" },
  "pal.services": { en: "Services", "zh-Hant": "公共服務", ja: "公共サービス" },
  "pal.nature": { en: "Nature and clearing", "zh-Hant": "自然與清理", ja: "自然と整地" },
  "pal.edit": { en: "Edit", "zh-Hant": "編輯", ja: "編集" },
  "tool.road": { en: "Road", "zh-Hant": "道路", ja: "道路" },
  "tool.bridge": { en: "Bridge", "zh-Hant": "橋", ja: "橋" },
  "tool.tree": { en: "Tree", "zh-Hant": "樹", ja: "木" },
  "tool.remove": { en: "Remove", "zh-Hant": "移除", ja: "撤去" },
  "tool.bulldoze": { en: "Bulldoze", "zh-Hant": "推平", ja: "整地" },
  "tool.move": { en: "Move", "zh-Hant": "搬移", ja: "移動" },
  "tool.copy": { en: "Copy", "zh-Hant": "複製", ja: "コピー" },
  "hint.build": { en: "Click to place. R turns it. It faces the nearest road by itself.", "zh-Hant": "點擊放置。按 R 旋轉。會自動面向最近的道路。", ja: "クリックで配置。R で回転。近くの道路に自動で向きます。" },
  "hint.road": { en: "Click a start tile, then an end tile. Right-click or Esc cancels.", "zh-Hant": "先點起點，再點終點。右鍵或 Esc 取消。", ja: "始点をクリック、次に終点。右クリックか Esc で取消。" },
  "hint.bridge": { en: "Click on one bank, then the other. Bridges run straight.", "zh-Hant": "先點一邊河岸，再點另一邊。橋只能直線。", ja: "片岸をクリックしてから対岸へ。橋はまっすぐです。" },
  "hint.tree": { en: "Click to plant a tree on empty land.", "zh-Hant": "點擊空地種樹。", ja: "空き地をクリックして木を植えます。" },
  "hint.remove": { en: "Click a building, road or tree to remove it.", "zh-Hant": "點擊建築、道路或樹木將其移除。", ja: "建物・道路・木をクリックして撤去。" },
  "hint.bulldoze": { en: "Click one corner, then the other, to clear an area. Your own house is never bulldozed.", "zh-Hant": "點一角再點對角，清理一個範圍。你的家不會被推平。", ja: "角をクリックし、対角をクリックして整地。自宅は消えません。" },
  "hint.move": { en: "Click a building to pick it up (refunded), then click where it should go. Ctrl+Z puts it back.", "zh-Hant": "點擊建築拿起（退回費用），再點新位置。Ctrl+Z 放回原處。", ja: "建物をクリックして持ち上げ（返金）、置き場所をクリック。Ctrl+Z で元に戻します。" },
  "hint.copy": { en: "Click a building to copy it, then click to place copies. Esc stops.", "zh-Hant": "點擊建築複製，再點擊放置副本。Esc 停止。", ja: "建物をクリックしてコピーし、クリックで配置。Esc で終了。" },
  "hint.pan": { en: "Drag to move the map, right-drag or Q/E to turn, wheel or pinch to zoom. WASD also moves.", "zh-Hant": "拖曳移動地圖，右鍵拖曳或 Q/E 旋轉，滾輪或雙指縮放。WASD 亦可移動。", ja: "ドラッグで移動、右ドラッグか Q/E で回転、ホイールかピンチでズーム。WASD でも移動。" },
  "rot.auto": { en: "Facing {dir} (towards the road). Press R to turn.", "zh-Hant": "朝向{dir}（面向道路）。按 R 旋轉。", ja: "向き：{dir}（道路側）。R で回転。" },
  "rot.manual": { en: "Facing {dir} (set with R). Press R to turn.", "zh-Hant": "朝向{dir}（用 R 設定）。按 R 旋轉。", ja: "向き：{dir}（R で指定）。R で回転。" },
  "dir.0": { en: "south", "zh-Hant": "南", ja: "南" },
  "dir.1": { en: "east", "zh-Hant": "東", ja: "東" },
  "dir.2": { en: "north", "zh-Hant": "北", ja: "北" },
  "dir.3": { en: "west", "zh-Hant": "西", ja: "西" },
  "tool.path": { en: "Path", "zh-Hant": "步道", ja: "歩道" },
  "tool.rail": { en: "Railway", "zh-Hant": "鐵路", ja: "線路" },
  "pal.zones": { en: "Zones", "zh-Hant": "分區", ja: "区画" },
  "tool.zoneHome": { en: "Homes zone", "zh-Hant": "住宅區", ja: "住宅区画" },
  "tool.zoneShop": { en: "Shops zone", "zh-Hant": "商業區", ja: "商業区画" },
  "tool.zoneOffice": { en: "Offices zone", "zh-Hant": "辦公區", ja: "オフィス区画" },
  "tool.dezone": { en: "De-zone", "zh-Hant": "取消分區", ja: "区画解除" },
  "hint.path": { en: "Click a start tile, then an end tile. Paths join parks and plazas and spread their calm. Cars never use them.", "zh-Hant": "先點起點，再點終點。步道連接公園和廣場，延伸它們的寧靜。汽車不會使用。", ja: "始点と終点をクリック。歩道は公園や広場をつなぎ、やすらぎを広げます。車は通りません。" },
  "hint.rail": { en: "Click a start tile, then an end tile. Rail crosses roads (level crossing) and water (rail bridge). A station next to rail works fully.", "zh-Hant": "先點起點，再點終點。鐵路可橫過道路（平交道）和水面（鐵路橋）。車站接上鐵路才會全面運作。", ja: "始点と終点をクリック。線路は道路（踏切）や水面（鉄橋）を越えられます。線路に接した駅が本来の力を発揮します。" },
  "hint.zone": { en: "Click one corner, then the other. People build on zoned land next to a road when there is demand, free of charge.", "zh-Hant": "點一角再點對角。有需求時，居民會在臨路的分區土地上自行建設，不用花錢。", ja: "角をクリックし、対角をクリック。需要があると、道路沿いの区画に人々が無料で建てていきます。" },
  "hint.dezone": { en: "Click one corner, then the other, to remove zoning. Buildings stay.", "zh-Hant": "點一角再點對角以取消分區。建築會保留。", ja: "角と対角をクリックして区画を解除。建物は残ります。" },
  "hint.start": { en: "Click to start here.", "zh-Hant": "點擊從這裏開始。", ja: "クリックしてここから始めます。" },
  "hint.zoneEnd": { en: "Click the opposite corner.", "zh-Hant": "點擊對角。", ja: "対角をクリックします。" },
  "ov.title": { en: "Map overlay", "zh-Hant": "地圖圖層", ja: "マップ表示" },
  "ov.none": { en: "None", "zh-Hant": "無", ja: "なし" },
  "ov.zones": { en: "Zones", "zh-Hant": "分區", ja: "区画" },
  "undo": { en: "↶ Undo", "zh-Hant": "↶ 復原", ja: "↶ 元に戻す" },
  "redo": { en: "↷ Redo", "zh-Hant": "↷ 重做", ja: "↷ やり直す" },
  "undo.title": { en: "Undo the last change (Ctrl+Z)", "zh-Hant": "復原上一步（Ctrl+Z）", ja: "直前の変更を元に戻す（Ctrl+Z）" },
  "redo.title": { en: "Redo (Ctrl+Y)", "zh-Hant": "重做（Ctrl+Y）", ja: "やり直す（Ctrl+Y）" },
  "cost": { en: "Cost {cost}", "zh-Hant": "費用 {cost}", ja: "費用 {cost}" },

  // Building names
  "kind.house": { en: "House", "zh-Hant": "住宅", ja: "一戸建て" },
  "kind.apartment": { en: "Apartments", "zh-Hant": "公寓", ja: "アパート" },
  "kind.myhouse": { en: "My house", "zh-Hant": "我的家", ja: "マイホーム" },
  "kind.office": { en: "Office tower", "zh-Hant": "辦公大樓", ja: "オフィスビル" },
  "kind.shop_clothing": { en: "Clothing", "zh-Hant": "服裝店", ja: "洋服店" },
  "kind.shop_furniture": { en: "Furniture", "zh-Hant": "傢俬店", ja: "家具店" },
  "kind.shop_appliance": { en: "Appliances", "zh-Hant": "電器店", ja: "家電店" },
  "kind.cafe": { en: "Cafe", "zh-Hant": "咖啡店", ja: "喫茶店" },
  "kind.bakery": { en: "Bakery", "zh-Hant": "麵包店", ja: "パン屋" },
  "kind.grocery": { en: "Grocery", "zh-Hant": "超市", ja: "スーパー" },
  "kind.bookshop": { en: "Bookshop", "zh-Hant": "書店", ja: "書店" },
  "kind.bank": { en: "Bank", "zh-Hant": "銀行", ja: "銀行" },
  "kind.museum": { en: "Museum", "zh-Hant": "博物館", ja: "博物館" },
  "kind.park": { en: "Park", "zh-Hant": "公園", ja: "公園" },
  "kind.school": { en: "School", "zh-Hant": "學校", ja: "学校" },
  "kind.clinic": { en: "Clinic", "zh-Hant": "診所", ja: "診療所" },
  "kind.fire": { en: "Fire station", "zh-Hant": "消防局", ja: "消防署" },
  "kind.police": { en: "Police box", "zh-Hant": "警崗", ja: "交番" },
  "kind.library": { en: "Library", "zh-Hant": "圖書館", ja: "図書館" },
  "kind.power": { en: "Solar farm", "zh-Hant": "太陽能發電場", ja: "太陽光発電所" },
  "kind.water": { en: "Water works", "zh-Hant": "水務設施", ja: "浄水場" },
  "kind.recycling": { en: "Recycling centre", "zh-Hant": "回收中心", ja: "リサイクルセンター" },
  "kind.station": { en: "Train station", "zh-Hant": "火車站", ja: "駅" },
  "kind.busstop": { en: "Bus stop", "zh-Hant": "巴士站", ja: "バス停" },
  "kind.plaza": { en: "Plaza", "zh-Hant": "廣場", ja: "広場" },

  // Dashboard
  "dash.title": { en: "📊 City report", "zh-Hant": "📊 城市報告", ja: "📊 街のレポート" },
  "dash.open": { en: "📊 Report", "zh-Hant": "📊 報告", ja: "📊 レポート" },
  "dash.close": { en: "Close", "zh-Hant": "關閉", ja: "閉じる" },
  "dash.money": { en: "Money", "zh-Hant": "資金", ja: "資金" },
  "dash.income": { en: "Income per day", "zh-Hant": "每日收入", ja: "1日の収入" },
  "dash.upkeep": { en: "Upkeep per day", "zh-Hant": "每日維護費", ja: "1日の維持費" },
  "dash.population": { en: "Population", "zh-Hant": "人口", ja: "人口" },
  "dash.jobs": { en: "Jobs", "zh-Hant": "職位", ja: "仕事" },
  "dash.happiness": { en: "Happiness", "zh-Hant": "幸福度", ja: "幸福度" },
  "dash.landValue": { en: "Land value", "zh-Hant": "地價", ja: "地価" },
  "dash.pollution": { en: "Pollution", "zh-Hant": "污染", ja: "汚染" },
  "dash.noise": { en: "Noise", "zh-Hant": "噪音", ja: "騒音" },
  "dash.demand": { en: "Demand: homes {r} · shops {c} · offices {o}", "zh-Hant": "需求：住宅 {r} · 商店 {c} · 辦公 {o}", ja: "需要：住宅 {r} · 商業 {c} · オフィス {o}" },
  "dash.coverage": { en: "Service coverage", "zh-Hant": "服務覆蓋", ja: "サービスの範囲" },
  "dash.tax": { en: "Tax rate", "zh-Hant": "稅率", ja: "税率" },
  "dash.funding": { en: "Service funding", "zh-Hant": "服務資助", ja: "サービス予算" },
  "dash.policies": { en: "Policies", "zh-Hant": "政策", ja: "政策" },
  "dash.milestones": { en: "Milestones", "zh-Hant": "里程碑", ja: "マイルストーン" },
  "dash.news": { en: "City news", "zh-Hant": "城市新聞", ja: "街のニュース" },
  "dash.history": { en: "Last 30 days", "zh-Hant": "最近 30 日", ja: "最近30日" },
  "dash.districts": { en: "Districts", "zh-Hant": "分區", ja: "地区" },
  "dash.grant": { en: "A community grant topped up the budget. Building never stops.", "zh-Hant": "社區撥款補充了預算，建設不會停止。", ja: "地域の助成金で予算を補いました。建設は止まりません。" },
  "svc.power": { en: "Power", "zh-Hant": "電力", ja: "電気" },
  "svc.water": { en: "Water", "zh-Hant": "供水", ja: "水道" },
  "svc.waste": { en: "Waste", "zh-Hant": "垃圾處理", ja: "ごみ処理" },
  "svc.internet": { en: "Internet", "zh-Hant": "互聯網", ja: "インターネット" },
  "svc.fire": { en: "Fire", "zh-Hant": "消防", ja: "消防" },
  "svc.health": { en: "Clinic", "zh-Hant": "醫療", ja: "医療" },
  "svc.education": { en: "School", "zh-Hant": "教育", ja: "教育" },
  "svc.library": { en: "Library", "zh-Hant": "圖書館", ja: "図書館" },
  "svc.safety": { en: "Safety", "zh-Hant": "治安", ja: "安全" },
  "svc.transport": { en: "Transport", "zh-Hant": "交通", ja: "交通" },
  "svc.parks": { en: "Parks", "zh-Hant": "公園", ja: "公園" },
  "pol.greenRoofs": { en: "Green roofs (less pollution, +upkeep)", "zh-Hant": "綠化屋頂（減少污染，增加維護費）", ja: "屋上緑化（汚染減少、維持費増）" },
  "pol.quietNights": { en: "Quiet nights (less noise, fewer night cars)", "zh-Hant": "寧靜夜晚（減少噪音和夜間車輛）", ja: "静かな夜（騒音と夜の車を減らす）" },
  "pol.shopLocal": { en: "Shop local (shops earn more, offices less)", "zh-Hant": "支持本地小店（商店收入增加，辦公減少）", ja: "地元で買い物（お店の収入増、オフィス減）" },
  "pol.cycling": { en: "Cycling city (more bikes, fewer cars)", "zh-Hant": "單車城市（更多單車，更少汽車）", ja: "自転車の街（自転車増、車減）" },

  // News (keys come from game/sim.ts)
  "news.milestone": { en: "🎉 {pop} residents! The city gets {reward} from the region.{unlocks}", "zh-Hant": "🎉 居民達 {pop} 人！地區撥款 {reward}。{unlocks}", ja: "🎉 住民 {pop} 人！地域から {reward} の交付金。{unlocks}" },
  "news.unlocks": { en: " New: {list}.", "zh-Hant": "新解鎖：{list}。", ja: "新登場：{list}。" },
  "news.grant": { en: "🤝 A community grant of {amount} keeps the budget healthy.", "zh-Hant": "🤝 社區撥款 {amount}，預算保持健康。", ja: "🤝 地域の助成金 {amount} で予算は安心です。" },
  "news.daily": { en: "🗞 Morning paper: {pop} residents, {happy}% happy, {money} in the bank.", "zh-Hant": "🗞 晨報：{pop} 位居民，{happy}% 感到幸福，庫存 {money}。", ja: "🗞 朝刊：住民 {pop} 人、幸福度 {happy}%、資金 {money}。" },
  "news.incident.roadworks": { en: "🚧 Roadworks on a few streets today: traffic is a little slower.", "zh-Hant": "🚧 今日幾條街道修路，交通稍慢。", ja: "🚧 今日は道路工事。車が少しゆっくりです。" },
  "news.incident.festival": { en: "🏮 A street festival! Shops are busy and everyone is cheerful.", "zh-Hant": "🏮 街頭節慶！商店熱鬧，大家都很開心。", ja: "🏮 お祭りです！お店はにぎわい、みんな笑顔。" },
  "news.incident.rain": { en: "☔ Heavy rain today. A cosy day for the cafés.", "zh-Hant": "☔ 今日大雨，正好去咖啡店。", ja: "☔ 今日は大雨。喫茶店日和です。" },
  "news.incident.powerSaving": { en: "💡 Power-saving day: lights a little dimmer, everyone helps.", "zh-Hant": "💡 節能日：燈光稍暗，大家一起出力。", ja: "💡 節電の日：明かりを少し控えめに。" },
  "news.incident.lostPet": { en: "🐈 A lost cat was found by neighbours and is home safe.", "zh-Hant": "🐈 走失的貓被鄰居找到，平安回家。", ja: "🐈 迷子の猫が近所の人に見つけられ、無事に帰りました。" },
  "news.incident.cleanup": { en: "🧹 Community clean-up day: the parks sparkle (+500 donations).", "zh-Hant": "🧹 社區清潔日：公園煥然一新（+500 捐款）。", ja: "🧹 地域の清掃日：公園がぴかぴかに（寄付 +500）。" },
  "dash.unlock": { en: "Unlocks at {pop} residents", "zh-Hant": "居民達 {pop} 人解鎖", ja: "住民 {pop} 人で解禁" },
  "dash.free": { en: "Free building (sandbox)", "zh-Hant": "免費建設（沙盒）", ja: "無料で建設（サンドボックス）" },
  "dash.dayN": { en: "Day {day}", "zh-Hant": "第 {day} 日", ja: "{day}日目" },
  "dash.incidentNone": { en: "A calm day.", "zh-Hant": "平靜的一天。", ja: "穏やかな一日。" },

  // Settings
  "set.textScale": { en: "Text size", "zh-Hant": "文字大小", ja: "文字の大きさ" },
  "set.adaptive": { en: "Automatic quality (lowers resolution only when the frame rate drops)", "zh-Hant": "自動畫質（只在幀率下降時降低解像度）", ja: "自動画質（フレームレートが下がったときだけ解像度を下げる）" },
  "set.reducedMotion": { en: "Reduce motion", "zh-Hant": "減少動態效果", ja: "動きを減らす" },
  "set.reduceFlashing": { en: "Reduce flashing", "zh-Hant": "減少閃爍", ja: "点滅を減らす" },
  "set.colourSafe": { en: "Colour-blind-safe colours", "zh-Hant": "色盲友善顏色", ja: "色覚に配慮した配色" },
  "set.captions": { en: "Captions for sounds", "zh-Hant": "聲音字幕", ja: "音の字幕" },
  "set.volume": { en: "Volume", "zh-Hant": "音量", ja: "音量" },
  "set.music": { en: "Music", "zh-Hant": "音樂", ja: "音楽" },
  "set.ambience": { en: "Ambience", "zh-Hant": "環境音", ja: "環境音" },
  "set.effects": { en: "Effects", "zh-Hant": "音效", ja: "効果音" },
  "set.mute": { en: "Mute all", "zh-Hant": "全部靜音", ja: "すべて消音" },
  "set.open": { en: "⚙ Settings", "zh-Hant": "⚙ 設定", ja: "⚙ 設定" },
  "world.title": { en: "World test controls", "zh-Hant": "世界測試控制", ja: "世界のテスト操作" },
  "world.date": { en: "Date", "zh-Hant": "日期", ja: "日付" },
  "world.dateFmt": { en: "{day} {month}", "zh-Hant": "{month}{day}日", ja: "{month}{day}日" },
  "world.season": { en: "Season look", "zh-Hant": "季節外觀", ja: "季節の見た目" },
  "world.weather": { en: "Weather", "zh-Hant": "天氣", ja: "天気" },
  "world.event": { en: "Jump to event", "zh-Hant": "跳到節日", ja: "イベントへ移動" },
  "world.today": { en: "Today: {list}", "zh-Hant": "今日：{list}", ja: "今日：{list}" },
  "world.none": { en: "no event", "zh-Hant": "沒有節日", ja: "イベントなし" },
  "world.auto": { en: "Follow the calendar", "zh-Hant": "跟隨日曆", ja: "カレンダーどおり" },
  "world.animeOnly": { en: "Weather, seasons and fireworks show in the anime city look.", "zh-Hant": "天氣、季節和煙花只在動畫城市外觀中顯示。", ja: "天気・季節・花火はアニメ風の街で表示されます。" },
  "season.spring": { en: "Spring", "zh-Hant": "春", ja: "春" },
  "season.summer": { en: "Summer", "zh-Hant": "夏", ja: "夏" },
  "season.autumn": { en: "Autumn", "zh-Hant": "秋", ja: "秋" },
  "season.winter": { en: "Winter", "zh-Hant": "冬", ja: "冬" },
  "weather.clear": { en: "☀ Clear", "zh-Hant": "☀ 晴", ja: "☀ 晴れ" },
  "weather.cloudy": { en: "☁ Cloudy", "zh-Hant": "☁ 多雲", ja: "☁ くもり" },
  "weather.rain": { en: "☔ Rain", "zh-Hant": "☔ 雨", ja: "☔ 雨" },
  "weather.snow": { en: "❄ Snow", "zh-Hant": "❄ 雪", ja: "❄ 雪" },
  "event.newYear": { en: "New Year", "zh-Hant": "新年", ja: "お正月" },
  "event.snowFestival": { en: "Snow festival", "zh-Hant": "雪祭", ja: "雪まつり" },
  "event.hanami": { en: "Cherry-blossom viewing", "zh-Hant": "賞櫻", ja: "お花見" },
  "event.summerFestival": { en: "Summer festival", "zh-Hant": "夏日祭", ja: "夏祭り" },
  "event.fireworks": { en: "Fireworks night", "zh-Hant": "煙花之夜", ja: "花火大会" },
  "event.schoolFestival": { en: "School festival", "zh-Hant": "學園祭", ja: "文化祭" },
  "event.halloween": { en: "Halloween", "zh-Hant": "萬聖節", ja: "ハロウィン" },
  "event.autumnMarket": { en: "Autumn market", "zh-Hant": "秋日市集", ja: "秋のマルシェ" },
  "event.christmasMarket": { en: "Christmas market", "zh-Hant": "聖誕市集", ja: "クリスマスマーケット" },
  "event.nightMarket": { en: "Saturday night market", "zh-Hant": "週六夜市", ja: "土曜の夜市" },
  "news.event.newYear": { en: "🎍 Happy New Year! Fireworks tonight.", "zh-Hant": "🎍 新年快樂！今晚有煙花。", ja: "🎍 あけましておめでとう！今夜は花火。" },
  "news.event.snowFestival": { en: "⛄ The snow festival opens with stalls and lanterns.", "zh-Hant": "⛄ 雪祭開幕，有攤檔和燈籠。", ja: "⛄ 雪まつりが始まりました。屋台と提灯も。" },
  "news.event.hanami": { en: "🌸 Cherry blossom season: picnics under the trees.", "zh-Hant": "🌸 櫻花季：在樹下野餐。", ja: "🌸 お花見の季節。木の下でピクニック。" },
  "news.event.summerFestival": { en: "🏮 The summer festival begins: yukata, stalls and drums.", "zh-Hant": "🏮 夏日祭開始：浴衣、攤檔和太鼓。", ja: "🏮 夏祭りが始まります：浴衣、屋台、太鼓。" },
  "news.event.fireworks": { en: "🎆 Fireworks over the river tonight!", "zh-Hant": "🎆 今晚河上有煙花！", ja: "🎆 今夜は川で花火大会！" },
  "news.event.schoolFestival": { en: "🎪 School festival: classes run cafés and plays.", "zh-Hant": "🎪 學園祭：各班開咖啡店和演話劇。", ja: "🎪 文化祭：クラスの喫茶店や劇。" },
  "news.event.halloween": { en: "🎃 Halloween: costumes on the shopping street.", "zh-Hant": "🎃 萬聖節：商店街上滿是變裝。", ja: "🎃 ハロウィン：商店街に仮装の人たち。" },
  "news.event.autumnMarket": { en: "🍁 The autumn market sells chestnuts and sweet potatoes.", "zh-Hant": "🍁 秋日市集有栗子和番薯。", ja: "🍁 秋のマルシェで栗と焼き芋。" },
  "news.event.christmasMarket": { en: "🎄 The Christmas market opens in the plaza.", "zh-Hant": "🎄 聖誕市集在廣場開幕。", ja: "🎄 広場でクリスマスマーケット開幕。" },
  "news.event.nightMarket": { en: "🌙 Saturday night market: food stalls until late.", "zh-Hant": "🌙 週六夜市：美食攤檔開到深夜。", ja: "🌙 土曜の夜市：遅くまで屋台が並びます。" },
  "life.open": { en: "🧺 My life", "zh-Hant": "🧺 我的生活", ja: "🧺 くらし" },
  "life.title": { en: "🧺 My life", "zh-Hant": "🧺 我的生活", ja: "🧺 くらし" },
  "life.wallet": { en: "Wallet", "zh-Hant": "錢包", ja: "財布" },
  "life.savings": { en: "Savings", "zh-Hant": "存款", ja: "貯金" },
  "life.loan": { en: "Loan", "zh-Hant": "貸款", ja: "ローン" },
  "life.perDay": { en: "{n} a day", "zh-Hant": "每日 {n}", ja: "1日 {n}" },
  "life.deposit": { en: "Save 1,000", "zh-Hant": "存 1,000", ja: "1,000 貯金" },
  "life.withdraw": { en: "Take 1,000", "zh-Hant": "提 1,000", ja: "1,000 引き出す" },
  "life.borrow": { en: "Borrow 10,000", "zh-Hant": "借 10,000", ja: "10,000 借りる" },
  "life.repay": { en: "Repay", "zh-Hant": "還款", ja: "返済" },
  "life.bankNote": { en: "Savings earn 0.2 % a day. One loan at a time: 5 % fee, paid over 20 days, no penalty if you miss a day.", "zh-Hant": "存款每日 0.2% 利息。每次只可一筆貸款：手續費 5%，分 20 日還，錯過一日也沒有罰款。", ja: "貯金は1日0.2%の利息。ローンは1件まで：手数料5%、20日で返済、払えない日も罰則なし。" },
  "life.activities": { en: "Activities", "zh-Hant": "活動", ja: "アクティビティ" },
  "life.fish": { en: "🎣 Go fishing", "zh-Hant": "🎣 去釣魚", ja: "🎣 釣りに行く" },
  "life.bugs": { en: "🦋 Catch bugs", "zh-Hant": "🦋 捉昆蟲", ja: "🦋 虫とり" },
  "life.shop": { en: "Shop: today's stock", "zh-Hant": "商店：今日貨品", ja: "お店：今日の品ぞろえ" },
  "life.buy": { en: "Buy", "zh-Hant": "購買", ja: "買う" },
  "life.inventory": { en: "Bag", "zh-Hant": "背包", ja: "持ち物" },
  "life.empty": { en: "Empty.", "zh-Hant": "空的。", ja: "空っぽです。" },
  "life.sell": { en: "Sell", "zh-Hant": "賣", ja: "売る" },
  "life.donate": { en: "Donate", "zh-Hant": "捐贈", ja: "寄贈" },
  "life.place": { en: "Place at home", "zh-Hant": "放到家中", ja: "家に置く" },
  "life.wear": { en: "Wear", "zh-Hant": "穿上", ja: "着る" },
  "life.home": { en: "My home: decoration {n}", "zh-Hant": "我的家：裝飾分 {n}", ja: "マイホーム：インテリア {n} 点" },
  "life.store": { en: "Store", "zh-Hant": "收起", ja: "しまう" },
  "life.outfit": { en: "Outfit: {name}", "zh-Hant": "服裝：{name}", ja: "服装：{name}" },
  "life.everyday": { en: "everyday clothes", "zh-Hant": "日常服", ja: "普段着" },
  "life.museum": { en: "Museum", "zh-Hant": "博物館", ja: "博物館" },
  "life.col.fish": { en: "Fish", "zh-Hant": "魚類", ja: "魚" },
  "life.col.insect": { en: "Insects", "zh-Hant": "昆蟲", ja: "虫" },
  "life.col.fossil": { en: "Fossils", "zh-Hant": "化石", ja: "化石" },
  "life.col.art": { en: "Art", "zh-Hant": "藝術品", ja: "美術品" },
  "life.residents": { en: "Neighbours", "zh-Hant": "鄰居", ja: "ご近所さん" },
  "life.talk": { en: "Chat", "zh-Hant": "聊天", ja: "話す" },
  "life.gift": { en: "Give {item}", "zh-Hant": "送{item}", ja: "{item}をあげる" },
  "life.likes": { en: "likes {kind}", "zh-Hant": "喜歡{kind}", ja: "{kind}が好き" },
  "life.goals": { en: "Today's goals (+300 each)", "zh-Hant": "今日目標（每項 +300）", ja: "今日の目標（各 +300）" },
  "life.ok": { en: "Done: {item}", "zh-Hant": "完成：{item}", ja: "完了：{item}" },
  "life.caught": { en: "Caught: {item}!", "zh-Hant": "捉到：{item}！", ja: "つかまえた：{item}！" },
  "life.no": { en: "Not possible right now.", "zh-Hant": "現在做不到。", ja: "今はできません。" },
  "goal.talk2": { en: "Chat with 2 neighbours", "zh-Hant": "和 2 位鄰居聊天", ja: "ご近所さん2人と話す" },
  "goal.catch1": { en: "Catch a fish or a bug", "zh-Hant": "捉一條魚或一隻昆蟲", ja: "魚か虫をつかまえる" },
  "goal.donate1": { en: "Donate to the museum", "zh-Hant": "向博物館捐贈", ja: "博物館に寄贈する" },
  "goal.buy1": { en: "Buy something at the shop", "zh-Hant": "在商店買東西", ja: "お店で買い物" },
  "goal.save500": { en: "Save 500 at the bank", "zh-Hant": "在銀行存 500", ja: "銀行に500貯金" },
  "pers.cheerful": { en: "cheerful", "zh-Hant": "開朗", ja: "明るい" },
  "pers.calm": { en: "calm", "zh-Hant": "沉穩", ja: "おだやか" },
  "pers.sporty": { en: "sporty", "zh-Hant": "愛運動", ja: "スポーツ好き" },
  "pers.bookish": { en: "bookish", "zh-Hant": "愛讀書", ja: "本好き" },
  "pers.artsy": { en: "artsy", "zh-Hant": "有藝術氣質", ja: "芸術家肌" },
  "pers.foodie": { en: "foodie", "zh-Hant": "愛美食", ja: "食いしん坊" },
  "ik.furniture": { en: "furniture", "zh-Hant": "傢俬", ja: "家具" },
  "ik.clothing": { en: "clothes", "zh-Hant": "衣服", ja: "服" },
  "ik.fish": { en: "fish", "zh-Hant": "魚", ja: "魚" },
  "ik.insect": { en: "insects", "zh-Hant": "昆蟲", ja: "虫" },
  "ik.fossil": { en: "fossils", "zh-Hant": "化石", ja: "化石" },
  "ik.art": { en: "art", "zh-Hant": "藝術品", ja: "美術品" },
  "ik.food": { en: "snacks", "zh-Hant": "小食", ja: "おやつ" },
  "file.title": { en: "City file", "zh-Hant": "城市檔案", ja: "街のファイル" },
  "file.export": { en: "⬇ Export city file", "zh-Hant": "⬇ 匯出城市檔案", ja: "⬇ 街を書き出す" },
  "file.import": { en: "⬆ Import city file", "zh-Hant": "⬆ 匯入城市檔案", ja: "⬆ 街を読み込む" },
  "file.note": { en: "A city file holds everything in your save. Importing replaces the current city (you are asked first).", "zh-Hant": "城市檔案包含存檔的全部內容。匯入會取代目前的城市（會先詢問你）。", ja: "街のファイルには保存データのすべてが入っています。読み込むと今の街と入れ替わります（確認があります）。" },
  "file.confirm": { en: "Replace the current city with this file?", "zh-Hant": "用這個檔案取代目前的城市？", ja: "今の街をこのファイルと入れ替えますか？" },
  "file.replace": { en: "Replace", "zh-Hant": "取代", ja: "入れ替える" },
  "pack.title": { en: "Content packs", "zh-Hant": "內容包", ja: "コンテンツパック" },
  "pack.load": { en: "📦 Load a pack (.json)", "zh-Hant": "📦 載入內容包（.json）", ja: "📦 パックを読み込む（.json）" },
  "pack.loaded": { en: "{name}: {items} items, {lines} chat lines", "zh-Hant": "{name}：{items} 件物品，{lines} 句對話", ja: "{name}：アイテム {items}、会話 {lines}" },
  "pack.remove": { en: "Remove", "zh-Hant": "移除", ja: "削除" },
  "pack.rejected": { en: "This pack was refused:", "zh-Hant": "此內容包被拒絕：", ja: "このパックは読み込めません：" },
  "pack.none": { en: "No packs loaded.", "zh-Hant": "未載入內容包。", ja: "パックはありません。" },
  "on": { en: "on", "zh-Hant": "開", ja: "オン" },
  "off": { en: "off", "zh-Hant": "關", ja: "オフ" },
} satisfies Record<string, Entry>;

export type StringKey = keyof typeof STRINGS;

/** Game messages (English, from src/game) and their translations. `{0}`, `{1}`… are captured parts. */
export const MESSAGE_PATTERNS: { re: RegExp; t: Entry; kinds?: number[]; places?: number[]; nested?: number[] }[] = [
  { re: /^(.+) built in (.+)\.$/, t: { en: "{0} built in {1}.", "zh-Hant": "已在{1}建成{0}。", ja: "{1}に{0}を建てました。" }, kinds: [0], places: [1] },
  { re: /^(.+) was removed\.$/, t: { en: "{0} was removed.", "zh-Hant": "已移除{0}。", ja: "{0}を撤去しました。" }, kinds: [0] },
  { re: /^Your house was removed\.$/, t: { en: "Your house was removed.", "zh-Hant": "已移除你的家。", ja: "自宅を撤去しました。" } },
  { re: /^A road is in the way\. Remove it first or pick another spot\.$/, t: { en: "A road is in the way. Remove it first or pick another spot.", "zh-Hant": "有道路擋住。請先移除或另選位置。", ja: "道路が邪魔です。先に撤去するか別の場所へ。" } },
  { re: /^Tree planted\.$/, t: { en: "Tree planted.", "zh-Hant": "已種樹。", ja: "木を植えました。" } },
  { re: /^Tree removed\.$/, t: { en: "Tree removed.", "zh-Hant": "已移除樹木。", ja: "木を撤去しました。" } },
  { re: /^Nothing to remove here\.$/, t: { en: "Nothing to remove here.", "zh-Hant": "這裏沒有可移除的東西。", ja: "ここには撤去するものがありません。" } },
  { re: /^Off the map\.$/, t: { en: "Off the map.", "zh-Hant": "超出地圖範圍。", ja: "地図の外です。" } },
  { re: /^Saved\.$/, t: { en: "Saved.", "zh-Hant": "已儲存。", ja: "保存しました。" } },
  { re: /^Saved (\d+) buildings to this browser\.$/, t: { en: "Saved {0} buildings to this browser.", "zh-Hant": "已把 {0} 座建築儲存到此瀏覽器。", ja: "建物 {0} 件をこのブラウザに保存しました。" } },
  { re: /^Loaded your city: (\d+) buildings\.$/, t: { en: "Loaded your city: {0} buildings.", "zh-Hant": "已載入你的城市：{0} 座建築。", ja: "街を読み込みました：建物 {0} 件。" } },
  { re: /^Auto-grow finished: (\d+) buildings\.$/, t: { en: "Auto-grow finished: {0} buildings.", "zh-Hant": "自動建城完成：{0} 座建築。", ja: "自動街づくり完了：建物 {0} 件。" } },
  { re: /^Auto-grow is building the city\. Press again to stop\.$/, t: { en: "Auto-grow is building the city. Press again to stop.", "zh-Hant": "正在自動建城。再按一次停止。", ja: "自動で街を作っています。もう一度押すと停止。" } },
  { re: /^Auto-grow stopped at (\d+) buildings\.$/, t: { en: "Auto-grow stopped at {0} buildings.", "zh-Hant": "自動建城已在 {0} 座建築時停止。", ja: "建物 {0} 件で自動街づくりを停止しました。" } },
  { re: /^Fresh land\. Build something!$/, t: { en: "Fresh land. Build something!", "zh-Hant": "全新土地，開始建設吧！", ja: "まっさらな土地です。何か建てましょう！" } },
  { re: /^Back to your city\.$/, t: { en: "Back to your city.", "zh-Hant": "返回你的城市。", ja: "自分の街に戻りました。" } },
  { re: /^Welcome! Pick a tool on the left, or press Auto-grow to see a whole city\.$/, t: { en: "Welcome! Pick a tool on the left, or press Auto-grow to see a whole city.", "zh-Hant": "歡迎！在左邊選一個工具，或按「自動建城」看看整個城市。", ja: "ようこそ！左の道具を選ぶか、自動街づくりで街全体を見てみましょう。" } },
  { re: /^No saved city yet\.$/, t: { en: "No saved city yet.", "zh-Hant": "還沒有已儲存的城市。", ja: "保存された街はまだありません。" } },
  { re: /^Undone: (.+)\.$/, t: { en: "Undone: {0}.", "zh-Hant": "已復原：{0}。", ja: "元に戻しました：{0}。" }, nested: [0] },
  { re: /^Redone: (.+)\.$/, t: { en: "Redone: {0}.", "zh-Hant": "已重做：{0}。", ja: "やり直しました：{0}。" }, nested: [0] },
  { re: /^Nothing to undo\.$/, t: { en: "Nothing to undo.", "zh-Hant": "沒有可復原的步驟。", ja: "元に戻す操作はありません。" } },
  { re: /^Nothing to redo\.$/, t: { en: "Nothing to redo.", "zh-Hant": "沒有可重做的步驟。", ja: "やり直す操作はありません。" } },
  { re: /^(.+) unlocks at (\d+) residents\.$/, t: { en: "{0} unlocks at {1} residents.", "zh-Hant": "{0}在居民達 {1} 人時解鎖。", ja: "{0}は住民 {1} 人で解禁されます。" }, kinds: [0] },
  { re: /^Not enough money: this (road|bridge) costs (\d+)\. Income arrives every morning\.$/, t: { en: "Not enough money: this {0} costs {1}. Income arrives every morning.", "zh-Hant": "資金不足：這段路需要 {1}。每天早上會有收入。", ja: "資金が足りません：費用 {1}。収入は毎朝入ります。" } },
  { re: /^Not enough money: (.+) costs (\d+)\. Income arrives every morning\.$/, t: { en: "Not enough money: {0} costs {1}. Income arrives every morning.", "zh-Hant": "資金不足：{0}需要 {1}。每天早上會有收入。", ja: "資金が足りません：{0}は {1}。収入は毎朝入ります。" }, kinds: [0] },
  { re: /^(.+) picked up\. Click where it should go$/, t: { en: "{0} picked up. Click where it should go.", "zh-Hant": "已拿起{0}。點擊新位置放下。", ja: "{0}を持ち上げました。置き場所をクリック。" }, kinds: [0] },
  { re: /^(.+) picked up\. Click where it should go\.$/, t: { en: "{0} picked up. Click where it should go.", "zh-Hant": "已拿起{0}。點擊新位置放下。", ja: "{0}を持ち上げました。置き場所をクリック。" }, kinds: [0] },
  { re: /^Use Remove and place your house again to move it\.$/, t: { en: "Use Remove and place your house again to move it.", "zh-Hant": "要搬家，請先移除再重新放置你的家。", ja: "自宅を動かすには、撤去してから置き直してください。" } },
  { re: /^(\d+) (path|rail) tiles? laid\.$/, t: { en: "{0} {1} tiles laid.", "zh-Hant": "已鋪設 {0} 格。", ja: "{0} マス敷きました。" } },
  { re: /^Zoned for (homes|shops|offices): (\d+) tiles?\.$/, t: { en: "Zoned for {0}: {1} tiles.", "zh-Hant": "已劃分 {1} 格。", ja: "{1} マスを区画にしました。" } },
  { re: /^De-zoned (\d+) tiles?\.$/, t: { en: "De-zoned {0} tiles.", "zh-Hant": "已取消 {0} 格分區。", ja: "{0} マスの区画を解除しました。" } },
  { re: /^(Path|Rail) removed\.$/, t: { en: "{0} removed.", "zh-Hant": "已移除。", ja: "撤去しました。" } },
  { re: /^A building is there\.$/, t: { en: "A building is there.", "zh-Hant": "那裏已有建築。", ja: "そこには建物があります。" } },
  { re: /^That's a road\.$/, t: { en: "That's a road.", "zh-Hant": "那是道路。", ja: "そこは道路です。" } },
  { re: /^There's already a tree there\.$/, t: { en: "There's already a tree there.", "zh-Hant": "那裏已經有樹。", ja: "そこにはもう木があります。" } },
];

const KIND_BY_LABEL: Record<string, StringKey> = {
  House: "kind.house", Apartments: "kind.apartment", "My house": "kind.myhouse", "Office tower": "kind.office", "Clothing shop": "kind.shop_clothing",
  "Furniture shop": "kind.shop_furniture", "Appliance shop": "kind.shop_appliance", Cafe: "kind.cafe", Bakery: "kind.bakery", Grocery: "kind.grocery",
  Bookshop: "kind.bookshop", Bank: "kind.bank", Museum: "kind.museum", Park: "kind.park", School: "kind.school", Clinic: "kind.clinic",
  "Fire station": "kind.fire", "Police box": "kind.police", Library: "kind.library", "Solar farm": "kind.power", "Water works": "kind.water",
  "Recycling centre": "kind.recycling", "Train station": "kind.station", "Bus stop": "kind.busstop", Plaza: "kind.plaza", "Your house": "kind.myhouse",
};

/** Item names (src/game/life.ts); content-pack items show their own name. */
const ITEM_NAMES: Record<string, [string, string, string]> = {
  sofa: ["Soft sofa", "軟沙發", "ふかふかソファ"], lamp: ["Paper lamp", "紙燈", "和紙ランプ"], kotatsu: ["Kotatsu table", "暖桌", "こたつ"],
  bookcase: ["Bookcase", "書櫃", "本棚"], plant: ["Potted plant", "盆栽", "観葉植物"], fridge: ["Fridge", "雪櫃", "冷蔵庫"], tv: ["Television", "電視", "テレビ"],
  futon: ["Futon", "床鋪", "布団"], yukata: ["Summer yukata", "夏日浴衣", "浴衣"], raincoat: ["Yellow raincoat", "黃色雨衣", "黄色いレインコート"],
  scarf: ["Wool scarf", "羊毛頸巾", "ウールのマフラー"], cap: ["Baseball cap", "棒球帽", "野球帽"], dango: ["Dango", "糰子", "だんご"],
  carp: ["Carp", "鯉魚", "コイ"], sweetfish: ["Sweetfish", "香魚", "アユ"], catfish: ["Catfish", "鯰魚", "ナマズ"], salmon: ["Salmon", "三文魚", "サケ"],
  smelt: ["Pond smelt", "西太公魚", "ワカサギ"], goby: ["Goby", "蝦虎魚", "ハゼ"], butterfly: ["Swallowtail", "鳳蝶", "アゲハチョウ"], cicada: ["Cicada", "蟬", "セミ"],
  firefly: ["Firefly", "螢火蟲", "ホタル"], dragonfly: ["Red dragonfly", "紅蜻蜓", "赤とんぼ"], beetle: ["Rhino beetle", "獨角仙", "カブトムシ"],
  ammonite: ["Ammonite", "菊石", "アンモナイト"], trilobite: ["Trilobite", "三葉蟲", "三葉虫"], print: ["Woodblock print", "木版畫", "浮世絵"], teabowl: ["Old tea bowl", "古茶碗", "古い茶碗"],
};

export function itemName(id: string, fallback: string): string {
  const e = ITEM_NAMES[id];
  if (!e) return fallback;
  return e[lang === "en" ? 0 : lang === "zh-Hant" ? 1 : 2];
}

/** District names (src/game/districts.ts). */
export const DISTRICT_NAMES: Record<string, Entry> = {
  Downtown: { en: "Downtown", "zh-Hant": "市中心", ja: "都心" },
  "Old Town": { en: "Old Town", "zh-Hant": "舊城", ja: "旧市街" },
  Riverside: { en: "Riverside", "zh-Hant": "河畔", ja: "川沿い" },
  Harbour: { en: "Harbour", "zh-Hant": "海港", ja: "港町" },
  Greenhill: { en: "Greenhill", "zh-Hant": "綠丘", ja: "緑ヶ丘" },
  "Market Quarter": { en: "Market Quarter", "zh-Hant": "市集區", ja: "商店街地区" },
  Parkside: { en: "Parkside", "zh-Hant": "公園畔", ja: "公園前" },
  "Maple Fields": { en: "Maple Fields", "zh-Hant": "楓田", ja: "楓野" },
  Bayview: { en: "Bayview", "zh-Hant": "灣景", ja: "湾見" },
};

export function districtName(name: string): string {
  return DISTRICT_NAMES[name]?.[lang] ?? name;
}

let lang: Lang = "en";
const listeners: (() => void)[] = [];

export function getLang(): Lang {
  return lang;
}

export function setLang(l: Lang): void {
  if (!LANGS.some((x) => x.id === l) || l === lang) return;
  lang = l;
  if (typeof document !== "undefined") document.documentElement.lang = l;
  for (const f of listeners) f();
}

export function onLangChange(f: () => void): void {
  listeners.push(f);
}

function fill(s: string, vars?: Record<string, string | number>): string {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

export function t(key: StringKey, vars?: Record<string, string | number>): string {
  const e: Entry = STRINGS[key];
  return fill(e[lang] ?? e.en, vars);
}

/** A game message in the current language (English when it is not in the table). */
export function translateMessage(msg: string): string {
  if (lang === "en" || !msg) return msg;
  for (const p of MESSAGE_PATTERNS) {
    const m = p.re.exec(msg);
    if (!m) continue;
    const parts = m.slice(1).map((v, i) => (p.kinds?.includes(i) && KIND_BY_LABEL[v] ? t(KIND_BY_LABEL[v]) : p.places?.includes(i) ? districtName(v) : p.nested?.includes(i) ? translateMessage(v + ".").replace(/[.。]$/, "") : v));
    return fill(p.t[lang], Object.fromEntries(parts.map((v, i) => [String(i), v])));
  }
  return msg;
}

/** Building name in the current language. */
export function kindName(kind: string): string {
  const key = `kind.${kind}` as StringKey;
  return key in STRINGS ? t(key) : kind;
}
