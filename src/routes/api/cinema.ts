import { createFileRoute } from "@tanstack/react-router";
import { FILMS } from "@/game-v2/play/films";

/** Which films on the bill the Internet Archive is still showing, so nobody sits down to a blank screen. */
export type CinemaReply = { ok: boolean; showing: string[]; gone: string[] };

const GOOD_FOR = 6 * 3600_000;
let kept: { until: number; value: CinemaReply } | null = null;

/** True if it is up, false if it is gone, null if there is no telling. */
async function up(id: string): Promise<boolean | null> {
  try {
    const r = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, { headers: { "user-agent": "PictureHouse/1.0", accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const m = (await r.json()) as { metadata?: { mediatype?: string }; files?: { name?: string; format?: string }[]; is_dark?: boolean };
    if (m.is_dark || m.metadata?.mediatype !== "movies") return false;
    return !!m.files?.some((f) => /\.(mp4|m4v)$/i.test(f.name ?? ""));
  } catch {
    return null;
  }
}

export const Route = createFileRoute("/api/cinema")({
  server: {
    handlers: {
      GET: async () => {
        if (!kept || kept.until < Date.now()) {
          const all = await Promise.all(FILMS.map((f) => up(f.id)));
          const showing = FILMS.filter((_, i) => all[i] === true).map((f) => f.id);
          const gone = FILMS.filter((_, i) => all[i] === false).map((f) => f.id);
          kept = { until: Date.now() + (all.includes(null) ? 60_000 : GOOD_FOR), value: { ok: showing.length > 0, showing, gone } };
        }
        return Response.json(kept.value, { headers: { "cache-control": kept.value.ok ? "public, max-age=600, s-maxage=3600" : "no-store" } });
      },
    },
  },
});
