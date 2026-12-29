// Seasonal photo frames (phase 5, AD): a decorated border drawn over a photo or a postcard, in canvas 2D.
// Every frame is drawn from fixed shapes and a seeded sequence, so the same frame always looks the same.
// The live view shows it on an overlay canvas; saving draws it again onto the picture.
import type { EventId, Season } from "../game/calendar";

export type FrameKind = "none" | "season" | "sakura" | "tsuyu" | "festival" | "leaves" | "snow";
export const FRAME_KINDS: FrameKind[] = ["none", "season", "sakura", "tsuyu", "festival", "leaves", "snow"];

/** Festivals that get the lantern frame (hanami keeps the blossom, the winter markets the snow). */
export const FESTIVAL_FRAME_EVENTS: EventId[] = ["newYear", "shrineFestival", "tanabata", "summerFestival", "fireworks", "schoolFestival"];

/** The frame "season" stands for today: festival lanterns on a festival day, otherwise the season's own. */
export function frameFor(season: Season, tsuyu: boolean, festival: boolean): Exclude<FrameKind, "none" | "season"> {
  if (festival) return "festival";
  if (tsuyu) return "tsuyu";
  return season === "spring" ? "sakura" : season === "summer" ? "festival" : season === "autumn" ? "leaves" : "snow";
}

/** The part of CanvasRenderingContext2D the frames use (so tests can record the calls). */
export type FrameCtx = Pick<
  CanvasRenderingContext2D,
  "save" | "restore" | "beginPath" | "closePath" | "moveTo" | "lineTo" | "arc" | "ellipse" | "fill" | "stroke" | "fillRect" | "strokeRect" | "translate" | "rotate" | "quadraticCurveTo"
> & { fillStyle: string | CanvasGradient | CanvasPattern; strokeStyle: string | CanvasGradient | CanvasPattern; lineWidth: number; globalAlpha: number };

function seeded(n: number): () => number {
  let s = n;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** Points along the border band (`band` wide) of a w x h picture, `n` of them, spread round the edge. */
function borderPoints(w: number, h: number, band: number, n: number, r: () => number): [number, number][] {
  const out: [number, number][] = [];
  const per = 2 * (w + h);
  for (let i = 0; i < n; i++) {
    const t = ((i + r() * 0.8) / n) * per;
    const inset = r() * band;
    if (t < w) out.push([t, inset]);
    else if (t < w + h) out.push([w - inset, t - w]);
    else if (t < 2 * w + h) out.push([2 * w + h - t, h - inset]);
    else out.push([inset, per - t]);
  }
  return out;
}

function petal(ctx: FrameCtx, x: number, y: number, s: number, a: number, colour: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(0, 0, s, s * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function blossom(ctx: FrameCtx, x: number, y: number, s: number, a: number): void {
  for (let k = 0; k < 5; k++) {
    const t = a + (k / 5) * Math.PI * 2;
    petal(ctx, x + Math.cos(t) * s * 0.7, y + Math.sin(t) * s * 0.7, s * 0.55, t, "#f9bccf");
  }
  ctx.fillStyle = "#f4889e";
  ctx.beginPath();
  ctx.arc(x, y, s * 0.22, 0, Math.PI * 2);
  ctx.fill();
}

/** A five-pointed maple leaf. */
function maple(ctx: FrameCtx, x: number, y: number, s: number, a: number, colour: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.fillStyle = colour;
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const t = -Math.PI / 2 + (k / 10) * Math.PI * 2;
    const rr = k % 2 ? s * 0.42 : s;
    if (k === 0) ctx.moveTo(Math.cos(t) * rr, Math.sin(t) * rr);
    else ctx.lineTo(Math.cos(t) * rr, Math.sin(t) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function flake(ctx: FrameCtx, x: number, y: number, s: number, a: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = Math.max(1, s * 0.14);
  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const t = (k / 6) * Math.PI * 2;
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(t) * s, Math.sin(t) * s);
  }
  ctx.stroke();
  ctx.restore();
}

function lantern(ctx: FrameCtx, x: number, y: number, s: number, colour: string): void {
  ctx.strokeStyle = "#3a3028";
  ctx.lineWidth = Math.max(1, s * 0.08);
  ctx.beginPath();
  ctx.moveTo(x, y - s * 1.1);
  ctx.lineTo(x, y - s * 0.75);
  ctx.stroke();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(x, y, s * 0.62, s * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2a2420";
  ctx.fillRect(x - s * 0.4, y - s * 0.85, s * 0.8, s * 0.14);
  ctx.fillRect(x - s * 0.4, y + s * 0.72, s * 0.8, s * 0.14);
}

/**
 * Draw a frame over the w x h area at (x0, y0). `seed` fixes the scatter. Returns the number of shapes drawn
 * (0 for "none"). The "season" kind must be resolved with frameFor first.
 */
export function drawFrame(ctx: FrameCtx, kind: FrameKind, x0: number, y0: number, w: number, h: number, seed = 7): number {
  if (kind === "none" || kind === "season" || w < 40 || h < 40) return 0;
  const r = seeded(seed * 7919 + 13);
  const unit = Math.min(w, h) / 22;
  const band = unit * 2.2;
  let shapes = 0;
  ctx.save();
  ctx.translate(x0, y0);
  // A soft tinted band round the edge, then the scattered motifs on it.
  const tint: Record<string, string> = { sakura: "#fbe4ec", tsuyu: "#c8d4e8", festival: "#2a1e3a", leaves: "#f6e2c8", snow: "#e8f0fa" };
  ctx.globalAlpha = kind === "festival" ? 0.55 : 0.7;
  ctx.fillStyle = tint[kind];
  ctx.fillRect(0, 0, w, band * 0.45);
  ctx.fillRect(0, h - band * 0.45, w, band * 0.45);
  ctx.fillRect(0, 0, band * 0.45, h);
  ctx.fillRect(w - band * 0.45, 0, band * 0.45, h);
  ctx.globalAlpha = 1;
  shapes += 4;
  const per = Math.round((2 * (w + h)) / (unit * 2.4));
  if (kind === "sakura") {
    for (const [x, y] of borderPoints(w, h, band, per, r)) {
      if (r() < 0.45) blossom(ctx, x, y, unit * (0.7 + r() * 0.5), r() * 6);
      else petal(ctx, x, y, unit * (0.3 + r() * 0.2), r() * 6, r() < 0.5 ? "#f9bccf" : "#fcd7e2");
      shapes++;
    }
  } else if (kind === "leaves") {
    const cols = ["#e05a28", "#f08a30", "#c8402a", "#d8a040"];
    for (const [x, y] of borderPoints(w, h, band, per, r)) {
      maple(ctx, x, y, unit * (0.55 + r() * 0.45), r() * 6, cols[Math.floor(r() * cols.length)]);
      shapes++;
    }
  } else if (kind === "snow") {
    for (const [x, y] of borderPoints(w, h, band, per, r)) {
      if (r() < 0.35) flake(ctx, x, y, unit * (0.5 + r() * 0.4), r());
      else {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(x, y, unit * (0.12 + r() * 0.18), 0, Math.PI * 2);
        ctx.fill();
      }
      shapes++;
    }
  } else if (kind === "tsuyu") {
    // Rain streaks down the sides and along the top, and hydrangea heads in the bottom corners.
    ctx.strokeStyle = "#9ab0d0";
    ctx.lineWidth = Math.max(1, unit * 0.12);
    for (const [x, y] of borderPoints(w, h, band, per, r)) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - unit * 0.25, y + unit * 0.9);
      ctx.stroke();
      shapes++;
    }
    const heads = ["#6a8ae8", "#9a7ae0", "#80b0f0", "#e890c0"];
    for (const [cx, cy] of [[band, h - band], [w - band, h - band]]) {
      for (let k = 0; k < 14; k++) {
        const a = r() * Math.PI * 2, d = r() * unit * 1.4;
        ctx.fillStyle = heads[k % heads.length];
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, unit * 0.42, 0, Math.PI * 2);
        ctx.fill();
        shapes++;
      }
    }
  } else if (kind === "festival") {
    // A string of lanterns swinging across the top, and fireworks sparks in the top corners.
    const n = Math.max(4, Math.round(w / (unit * 3.2)));
    ctx.strokeStyle = "#3a3028";
    ctx.lineWidth = Math.max(1, unit * 0.1);
    ctx.beginPath();
    ctx.moveTo(0, unit * 0.6);
    ctx.quadraticCurveTo(w / 2, unit * 2.6, w, unit * 0.6);
    ctx.stroke();
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      // On the curve (a symmetric quadratic: x is linear in t), the lantern's cord hanging from it.
      const y = unit * 0.6 + 4 * t * (1 - t) * unit;
      lantern(ctx, t * w, y + unit * 0.95, unit * 0.85, i % 2 ? "#fff0d8" : "#e8402c");
      shapes++;
    }
    for (const [cx, cy] of [[w * 0.12, h * 0.2], [w * 0.88, h * 0.16]]) {
      const cols = ["#ffd040", "#ff7ab0", "#7ad8ff"];
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        ctx.strokeStyle = cols[k % 3];
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * unit * 0.6, cy + Math.sin(a) * unit * 0.6);
        ctx.lineTo(cx + Math.cos(a) * unit * 1.6, cy + Math.sin(a) * unit * 1.6);
        ctx.stroke();
        shapes++;
      }
    }
  }
  ctx.restore();
  return shapes;
}
