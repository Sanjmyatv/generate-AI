"use client";

import { GOALS, ZODIAC_YEAR, type GoalId, type Sign } from "@/lib/zodiac";
import type { ZodiacReading } from "@/lib/zodiac-reading";

/**
 * Draws the shareable 2027 poster on a canvas: the portrait full-bleed, a huge gold "2027", the sign, and a short
 * reading. All text is drawn here with real fonts, never by the image model, so the Mongolian is always exact. The
 * preview, the download and the share all come from this one function with the same options, so a detail that is
 * switched off can never appear in the exported image. A canvas PNG carries no metadata.
 */

export const POSTER_W = 1080;
export const POSTER_H = 1920;

export interface PosterOptions {
  showSign: boolean;
  showReading: boolean;
  showGoals: boolean;
  showBirthdate: boolean;
  showAge: boolean;
  showName: boolean;
}

/** Privacy first: only the sign and the (non-personal) short reading are on unless the person turns more on. */
export const DEFAULT_POSTER_OPTIONS: PosterOptions = {
  showSign: true,
  showReading: true,
  showGoals: false,
  showBirthdate: false,
  showAge: false,
  showName: false,
};

export interface PosterData {
  portrait: HTMLImageElement;
  sign: Sign;
  reading: ZodiacReading;
  goals: GoalId[];
  /** Shown only when the matching option is on. */
  birthdateText: string;
  age: number;
  name: string;
}

export interface PosterFonts {
  display: string;
  body: string;
  /** Has text versions of ♈–♓, so phones draw a glyph instead of an emoji. */
  symbols: string;
}

const GOLD = ["#fff6d6", "#f7d27a", "#e2a93b", "#b8801f"];

function goldGradient(ctx: CanvasRenderingContext2D, y0: number, y1: number) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  GOLD.forEach((c, i) => g.addColorStop(i / (GOLD.length - 1), c));
  return g;
}

function setSpacing(ctx: CanvasRenderingContext2D, px: number) {
  // Supported by current Chrome, Edge and Safari; elsewhere the text is simply drawn without extra spacing.
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${px}px`;
}

/** Splits text into lines that fit `width`, at most `max` lines (the last one ends with "…" if cut). */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= width || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > max) {
    const kept = lines.slice(0, max);
    let last = kept[max - 1];
    while (last && ctx.measureText(`${last}…`).width > width) last = last.replace(/\s*\S+$/, "");
    kept[max - 1] = `${last}…`;
    return kept;
  }
  return lines;
}

/** A small deterministic random sequence, so a sign always gets the same constellation and stars. */
function seeded(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function drawSky(ctx: CanvasRenderingContext2D, sign: Sign) {
  const rand = seeded(sign.id);
  // Twinkling stars in the top sky.
  for (let i = 0; i < 90; i++) {
    const x = rand() * POSTER_W;
    const y = rand() * POSTER_H * 0.36;
    const r = rand() * 2.2 + 0.4;
    ctx.globalAlpha = 0.25 + rand() * 0.6;
    ctx.fillStyle = rand() > 0.8 ? "#f7d27a" : "#ffffff";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // A glowing constellation for the sign, top right.
  const points = Array.from({ length: 6 }, (_, i) => ({
    x: POSTER_W * 0.6 + rand() * POSTER_W * 0.34,
    y: 70 + i * 34 + rand() * 60,
  }));
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = "#f7d27a";
  ctx.lineWidth = 2;
  ctx.shadowColor = "rgba(247,210,122,0.9)";
  ctx.shadowBlur = 14;
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
  ctx.globalAlpha = 1;
  for (const p of points) {
    ctx.fillStyle = "#fff6d6";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

function pill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const r = h / 2;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawPoster(canvas: HTMLCanvasElement, data: PosterData, options: PosterOptions, fonts: PosterFonts) {
  canvas.width = POSTER_W;
  canvas.height = POSTER_H;
  const ctx = canvas.getContext("2d")!;
  const { portrait, sign, reading } = data;
  const pad = 84;
  const inner = POSTER_W - pad * 2;

  // Portrait, cover-fit.
  ctx.fillStyle = "#05030f";
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);
  const scale = Math.max(POSTER_W / portrait.naturalWidth, POSTER_H / portrait.naturalHeight);
  const w = portrait.naturalWidth * scale;
  const h = portrait.naturalHeight * scale;
  ctx.drawImage(portrait, (POSTER_W - w) / 2, (POSTER_H - h) / 2, w, h);

  // Deep midnight-purple fades top and bottom so the type reads on any picture.
  const top = ctx.createLinearGradient(0, 0, 0, POSTER_H * 0.46);
  top.addColorStop(0, "rgba(8,4,28,0.94)");
  top.addColorStop(0.55, "rgba(18,8,48,0.55)");
  top.addColorStop(1, "rgba(18,8,48,0)");
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, POSTER_W, POSTER_H * 0.46);
  const bottom = ctx.createLinearGradient(0, POSTER_H * 0.5, 0, POSTER_H);
  bottom.addColorStop(0, "rgba(6,3,20,0)");
  bottom.addColorStop(0.45, "rgba(10,5,32,0.72)");
  bottom.addColorStop(1, "rgba(5,2,16,0.97)");
  ctx.fillStyle = bottom;
  ctx.fillRect(0, POSTER_H * 0.5, POSTER_W, POSTER_H * 0.5);

  drawSky(ctx, sign);

  // ── Top: 2027, the sign, the theme ──
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.font = `900 310px ${fonts.display}`;
  setSpacing(ctx, -14);
  ctx.shadowColor = "rgba(226,169,59,0.55)";
  ctx.shadowBlur = 60;
  ctx.fillStyle = goldGradient(ctx, 110, 380);
  ctx.fillText(String(ZODIAC_YEAR), pad - 14, 380);
  ctx.shadowBlur = 0;

  let y = 470;
  if (options.showSign) {
    ctx.font = `800 54px ${fonts.display}`;
    setSpacing(ctx, 9);
    ctx.fillStyle = "#ffffff";
    const label = sign.nameMn.toUpperCase();
    ctx.fillText(label, pad, y);
    const lw = ctx.measureText(label).width;
    setSpacing(ctx, 0);
    ctx.font = `400 58px ${fonts.symbols}`;
    ctx.fillStyle = goldGradient(ctx, y - 50, y);
    ctx.fillText(`${sign.symbol}︎`, pad + lw + 22, y);
    y += 78;
  }
  ctx.font = `600 44px ${fonts.body}`;
  setSpacing(ctx, 0);
  ctx.fillStyle = "rgba(255,246,214,0.92)";
  for (const line of wrap(ctx, reading.title, inner, 2)) {
    ctx.fillText(line, pad, y);
    y += 56;
  }

  // ── Bottom block, stacked upward from the bottom margin ──
  type Block = { height: number; draw: (top: number) => void };
  const blocks: Block[] = [];

  const personal = [
    options.showName && data.name.trim() ? data.name.trim() : "",
    options.showBirthdate ? data.birthdateText : "",
    options.showAge ? `${ZODIAC_YEAR} онд ${data.age} нас` : "",
  ].filter(Boolean);
  if (personal.length) {
    blocks.push({
      height: 44,
      draw: (t) => {
        ctx.font = `500 30px ${fonts.body}`;
        setSpacing(ctx, 2);
        ctx.fillStyle = "rgba(255,255,255,0.7)";
        ctx.fillText(personal.join("  ·  "), pad, t + 32);
        setSpacing(ctx, 0);
      },
    });
  }

  // Motto: the biggest line of the bottom block.
  ctx.font = `800 54px ${fonts.display}`;
  const mottoLines = wrap(ctx, `“${reading.motto}”`, inner, 2);
  blocks.push({
    height: mottoLines.length * 66 + 10,
    draw: (t) => {
      ctx.font = `800 54px ${fonts.display}`;
      setSpacing(ctx, -1);
      ctx.fillStyle = goldGradient(ctx, t, t + mottoLines.length * 66);
      mottoLines.forEach((l, i) => ctx.fillText(l, pad, t + 54 + i * 66));
      setSpacing(ctx, 0);
    },
  });

  if (options.showReading) {
    ctx.font = `400 36px ${fonts.body}`;
    const lines = wrap(ctx, reading.summary, inner, 3);
    blocks.push({
      height: lines.length * 50 + 8,
      draw: (t) => {
        ctx.font = `400 36px ${fonts.body}`;
        ctx.fillStyle = "rgba(255,255,255,0.86)";
        lines.forEach((l, i) => ctx.fillText(l, pad, t + 38 + i * 50));
      },
    });
  }

  if (options.showGoals && data.goals.length) {
    const text = data.goals.map((g) => GOALS.find((x) => x.id === g)!.mn).join("  ·  ").toUpperCase();
    blocks.push({
      height: 46,
      draw: (t) => {
        ctx.font = `700 26px ${fonts.body}`;
        setSpacing(ctx, 4);
        ctx.fillStyle = "#f7d27a";
        ctx.fillText(text, pad, t + 30);
        setSpacing(ctx, 0);
      },
    });
  }

  // Keywords as gold-outlined pills.
  blocks.push({
    height: 70,
    draw: (t) => {
      ctx.font = `600 28px ${fonts.body}`;
      let x = pad;
      for (const word of reading.keywords) {
        const tw = ctx.measureText(word).width;
        const bw = tw + 44;
        if (x + bw > POSTER_W - pad) break;
        pill(ctx, x, t, bw, 54);
        ctx.fillStyle = "rgba(247,210,122,0.12)";
        ctx.fill();
        ctx.strokeStyle = "rgba(247,210,122,0.75)";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#fff6d6";
        ctx.fillText(word, x + 22, t + 37);
        x += bw + 14;
      }
    },
  });

  const gap = 26;
  let cursor = POSTER_H - 96;
  for (const block of blocks) {
    cursor -= block.height;
    block.draw(cursor);
    cursor -= gap;
  }

  // A thin gold line above the bottom block.
  const lineY = cursor + gap - 30;
  const line = ctx.createLinearGradient(pad, 0, pad + 260, 0);
  line.addColorStop(0, "rgba(247,210,122,0.9)");
  line.addColorStop(1, "rgba(247,210,122,0)");
  ctx.fillStyle = line;
  ctx.fillRect(pad, lineY, 260, 3);
}

/** The poster as a PNG file, ready to download or share. The name never contains personal details. */
export function posterFile(canvas: HTMLCanvasElement): Promise<File> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(new File([blob], "my-2027-zodiac-vision.png", { type: "image/png" })) : reject(new Error("export failed"))),
      "image/png",
    ),
  );
}
