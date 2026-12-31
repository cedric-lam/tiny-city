// Share codes (phase 3, J): blueprints, scenarios and postcard views as one line of text that can be pasted
// into a chat or an e-mail. The JSON is compressed (deflate) and written in URL-safe base64 with a short
// prefix for its kind. Decoding is bounded and the result is still checked by the usual parser for its kind.
export type ShareKind = "blueprint" | "scenario" | "view" | "pack" | "campaign";
/** Phase 4, Y2 adds content packs and campaigns. */
const PREFIX: Record<ShareKind, string> = { blueprint: "TCB1", scenario: "TCS1", view: "TCV1", pack: "TCP1", campaign: "TCC1" };
/** Longest code accepted, and largest unpacked text. */
export const SHARE_MAX_CODE = 400_000;
const SHARE_MAX_JSON = 2_000_000;

function toB64url(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) return null;
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, limit: number): Promise<Uint8Array | null> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(stream).getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export async function encodeShare(kind: ShareKind, data: unknown): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(data));
  const packed = await pipe(json, new CompressionStream("deflate-raw"), SHARE_MAX_CODE * 2);
  if (!packed) throw new Error("too large");
  return `${PREFIX[kind]}.${toB64url(packed)}`;
}

export async function decodeShare(code: string): Promise<{ ok: true; kind: ShareKind; data: unknown } | { ok: false; message: string }> {
  const c = code.trim().replace(/\s+/g, "");
  if (c.length > SHARE_MAX_CODE) return { ok: false, message: "That share code is too long." };
  const dot = c.indexOf(".");
  const kind = (Object.keys(PREFIX) as ShareKind[]).find((k) => PREFIX[k] === c.slice(0, dot));
  if (!kind) return { ok: false, message: "That is not a Tiny City share code." };
  const bytes = fromB64url(c.slice(dot + 1));
  if (!bytes || !bytes.length) return { ok: false, message: "That share code is damaged." };
  try {
    const raw = await pipe(bytes, new DecompressionStream("deflate-raw"), SHARE_MAX_JSON);
    if (!raw) return { ok: false, message: "That share code is too long." };
    return { ok: true, kind, data: JSON.parse(new TextDecoder().decode(raw)) };
  } catch {
    return { ok: false, message: "That share code is damaged." };
  }
}

/** A postcard view: where the camera was, the time and the map, and a short message. */
export interface SharedView {
  map: number;
  target: [number, number, number];
  position: [number, number, number];
  hour: number;
  message: string;
}

export function parseSharedView(d: unknown): SharedView | null {
  const o = d as Record<string, unknown>;
  const v3 = (a: unknown): a is [number, number, number] => Array.isArray(a) && a.length === 3 && a.every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) < 1e5);
  if (!o || typeof o !== "object" || !Number.isInteger(o.map) || !v3(o.target) || !v3(o.position)) return null;
  const hour = typeof o.hour === "number" && Number.isFinite(o.hour) ? ((o.hour % 24) + 24) % 24 : 12;
  const message = typeof o.message === "string" ? o.message.replace(/[\u0000-\u001f]/g, " ").slice(0, 120) : "";
  return { map: o.map as number, target: o.target, position: o.position, hour, message };
}
