// Icons that do not depend on one system font (phase 4, L4). The palette and panels use emoji, which on
// Windows come from Segoe UI Emoji alone; where an emoji cannot be drawn, a palette button shows a letter
// badge from its own label instead, and inline symbols switch to plain characters that every text font has
// (the WGL4 set: Arial, Segoe UI, Helvetica, DejaVu, Noto Sans...). Settings can force either style.

export type IconStyle = "auto" | "emoji" | "letters";

/** Emoji fonts on Windows, macOS, Linux, Android and Firefox's bundled one, then symbol fonts. */
export const EMOJI_FONTS = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", "Twemoji Mozilla", "EmojiOne Color", "Android Emoji", "Segoe UI Symbol", "Noto Sans Symbols 2", "Noto Sans Symbols", sans-serif';

/** Plain stand-ins for the inline symbols (from WGL4 or Latin-1). */
export const PLAIN: Record<string, string> = {
  "💰": "¤", "💼": "■", "👥": "☻", "☺": "☺", "◆": "♦", "✔": "√", "○": "○", "★": "♦", "☆": "◊", "♥": "♥", "✕": "×", "✖": "×",
  "☰": "≡", "📻": "♪", "✉": "□", "📩": "■", "🎲": "?", "⭐": "♦", "🗺": "□", "◼": "■", "⏸": "■", "⏹": "■",
};

/** Last resort where even the plain stand-in cannot be drawn (a font without WGL4, as on this build machine). */
export const ASCII: Record<string, string> = { "☺": ":)", "☻": "#", "♦": "*", "◊": "o", "√": "v", "○": "o", "♥": "<3", "≡": "=", "♪": "~", "□": "o", "■": "*", "•": "-" };

let style: IconStyle = "auto";
const listeners: (() => void)[] = [];
const cache = new Map<string, boolean>();
let probe: CanvasRenderingContext2D | null | undefined;
let blank: string | null = null;

/** Tested in a browser: can this emoji be drawn by the fonts on this machine? (Not a missing-glyph box.) */
export function canDraw(ch: string): boolean {
  const hit = cache.get(ch);
  if (hit !== undefined) return hit;
  let ok = true;
  try {
    if (probe === undefined) probe = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    if (probe) {
      const c = probe;
      c.canvas.width = c.canvas.height = 24;
      const draw = (s: string): string => {
        c.clearRect(0, 0, 24, 24);
        c.font = `20px ${EMOJI_FONTS}`;
        c.textBaseline = "top";
        c.fillStyle = "#000";
        c.fillText(s, 2, 2);
        const d = c.getImageData(0, 0, 24, 24).data;
        let ink = 0;
        for (let i = 3; i < d.length; i += 4) ink += d[i] ? 1 : 0;
        return ink ? Array.from(d).join(",") : "";
      };
      // A code point no font has: what a missing glyph looks like here (a box, or nothing).
      if (blank === null) blank = draw("\u{10FFFD}");
      const img = draw(ch);
      ok = img !== "" && img !== blank;
    }
  } catch {
    ok = true;
  }
  cache.set(ch, ok);
  return ok;
}

export function iconStyle(): IconStyle {
  return style;
}

export function setIconStyle(s: IconStyle): void {
  if (s === style) return;
  style = s;
  for (const f of listeners) f();
}

export function onIconChange(f: () => void): void {
  listeners.push(f);
}

/** Pure choice used by `icon`: the emoji, or its plain stand-in. */
export function chooseIcon(ch: string, s: IconStyle, drawable: (ch: string) => boolean): string {
  if (s === "emoji" || (s === "auto" && drawable(ch))) return ch;
  const plain = PLAIN[ch] ?? "•";
  return ASCII[plain] && !drawable(plain) ? ASCII[plain] : plain;
}

/** An inline symbol for text: the emoji where it can be drawn, otherwise a plain character. */
export function icon(ch: string): string {
  return chooseIcon(ch, style, canDraw);
}

/** Letter badge for a label: the first two letters of a Latin label, or the first character of a CJK one. */
export function badgeText(label: string): string {
  const s = label.replace(/^[^\p{L}\p{N}]+/u, "");
  const first = [...s][0] ?? "?";
  if (/\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}/u.test(first)) return first;
  const words = s.split(/[\s-]+/).filter(Boolean);
  if (words.length > 1 && /\p{L}/u.test(words[1][0] ?? "")) return (words[0][0] + words[1][0]).toUpperCase();
  return (s.slice(0, 1).toUpperCase() + s.slice(1, 2).toLowerCase()) || "?";
}

/** True when a palette button should show its letter badge instead of the emoji. */
export function useBadge(ch: string): boolean {
  return style === "letters" || (style === "auto" && !canDraw(ch));
}

/**
 * Text with emoji (in translated labels such as "🔊 Sound"): each emoji this machine cannot draw becomes its
 * plain stand-in, or is dropped with the space after it, so the label never starts with a blank box.
 */
export function plainText(text: string): string {
  if (style === "emoji" || !/\p{Extended_Pictographic}/u.test(text)) return text;
  return text.replace(/(\p{Extended_Pictographic})\uFE0F? ?/gu, (all, ch: string) => {
    if (style === "auto" && canDraw(ch)) return all;
    const plain = PLAIN[ch] ? chooseIcon(ch, style, canDraw) : "";
    return plain ? all.replace(/^\p{Extended_Pictographic}\uFE0F?/u, plain) : "";
  });
}
