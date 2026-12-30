import { createFileRoute } from "@tanstack/react-router";
import { FILMS } from "@/game-v2/play/films";

/**
 * Which films on the bill the Internet Archive is still showing, and for each the picture itself:
 * an address the game may put on the theater's own screen (the Archive has to allow that, so it
 * is asked). A film with no such address plays in the Archive's player instead.
 */
export type CinemaReply = { ok: boolean; showing: string[]; gone: string[]; reels: Record<string, string[]>; tried: Record<string, string[]> };

const AGENT = "PictureHouse/1.0";
const GOOD_FOR = 3 * 3600_000;
const BAD_FOR = 60_000;
let kept: { until: number; sure: boolean; value: CinemaReply } | null = null;

type Listed = { name?: string; format?: string; size?: string; height?: string; length?: string };

/** "4312.5" or "1:11:52", in seconds. */
const seconds = (v = "") => v.split(":").reduce((t, p) => t * 60 + (Number(p) || 0), 0);

/** The copy to run: the whole film, in a kind every browser plays, sharp enough and no heavier than it needs to be. */
function pickReel(files: Listed[]) {
  const all = files.filter((f) => /\.(mp4|m4v)$/i.test(f.name ?? ""));
  const whole = Math.max(0, ...all.map((f) => seconds(f.length)));
  const fit = all.filter((f) => !f.length || seconds(f.length) > whole * 0.8);
  const score = (f: Listed) => {
    const h = Number(f.height) || 0;
    const mb = (Number(f.size) || 0) / 1e6;
    return (/h\.?264/i.test(f.format ?? "") ? 0 : 400) + (h > 0 && h < 360 ? 300 : 0) + (h > 800 ? 500 : 0) + mb / 4;
  };
  return fit.sort((a, b) => score(a) - score(b))[0]?.name ?? null;
}

const HOME = "https://play.10letters.store";

/** Where a reel really lives, if it answers with film and lets another site draw it; and what it said. */
async function threads(url: string): Promise<{ at: string | null; said: string }> {
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), 12000);
  try {
    const r = await fetch(url, { headers: { "user-agent": AGENT, origin: HOME, range: "bytes=0-1" }, redirect: "follow", signal: stop.signal });
    const open = r.headers.get("access-control-allow-origin");
    const kind = r.headers.get("content-type") ?? "";
    const good = r.ok && r.url.startsWith("https:") && /^video\//i.test(kind) && (open === "*" || open === HOME);
    return { at: good ? r.url : null, said: `${r.status} ${r.headers.get("content-range") ?? "whole"} ${kind} allow=${open} ${new URL(r.url).host}` };
  } catch (e) {
    return { at: null, said: e instanceof Error ? e.name : "error" };
  } finally {
    clearTimeout(t);
    stop.abort();
  }
}

/** `up` is true if it is there, false if it is gone, null if there is no telling. */
async function look(id: string): Promise<{ up: boolean | null; reels: string[]; tried: string[] }> {
  try {
    const r = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, { headers: { "user-agent": AGENT, accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return { up: null, reels: [], tried: [] };
    const m = (await r.json()) as { metadata?: { mediatype?: string }; files?: Listed[]; is_dark?: boolean };
    if (m.is_dark || m.metadata?.mediatype !== "movies") return { up: false, reels: [], tried: [] };
    const name = pickReel(m.files ?? []);
    if (!name) return { up: false, reels: [], tried: [] };
    const file = `${encodeURIComponent(id)}/${name.split("/").map(encodeURIComponent).join("/")}`;
    const ways = [`https://archive.org/download/${file}`, `https://archive.org/cors/${file}`];
    const got = await Promise.all(ways.map(threads));
    const reels = got.flatMap((g, i) => (g.at ? [g.at, ways[i]!] : []));
    return { up: true, reels: [...new Set(reels)], tried: got.map((g, i) => `${ways[i]} ${g.said}`) };
  } catch {
    return { up: null, reels: [], tried: [] };
  }
}

export const Route = createFileRoute("/api/cinema")({
  server: {
    handlers: {
      GET: async () => {
        if (!kept || kept.until < Date.now()) {
          const all = await Promise.all(FILMS.map((f) => look(f.id)));
          const showing = FILMS.filter((_, i) => all[i]!.up === true).map((f) => f.id);
          const gone = FILMS.filter((_, i) => all[i]!.up === false).map((f) => f.id);
          const reels = Object.fromEntries(FILMS.flatMap((f, i) => (all[i]!.reels.length ? [[f.id, all[i]!.reels]] : [])));
          const tried = Object.fromEntries(FILMS.map((f, i) => [f.id, all[i]!.tried]));
          const sure = all.every((a) => a.up === false || a.reels.length > 0);
          kept = { until: Date.now() + (sure ? GOOD_FOR : BAD_FOR), sure, value: { ok: showing.length > 0, showing, gone, reels, tried } };
        }
        return Response.json(kept.value, { headers: { "cache-control": !kept.value.ok ? "no-store" : kept.sure ? "public, max-age=600, s-maxage=3600" : "public, max-age=60, s-maxage=60" } });
      },
    },
  },
});
