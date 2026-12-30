import { createFileRoute } from "@tanstack/react-router";
import { STATIONS, type Station } from "@/game-v2/play/stations";

/**
 * Where each Memphis station is streaming right now. The public radio directory
 * (radio-browser.info) lists the address every station gives out; this asks it for the ones on
 * the dial, keeps only secure streams a browser can play, checks one answers, and hands it over.
 */
export type RadioReply = { ok: boolean; streams: Record<string, string>; tried?: Record<string, string[]> };

const MIRRORS = ["de1", "de2", "fi1", "all"];
const AGENT = "CarRadio/1.0";
const GOOD_FOR = 30 * 60_000;
const BAD_FOR = 2 * 60_000;
let kept: { until: number; sure: boolean; value: RadioReply } | null = null;
/** The last address that answered for each station. */
const last: Record<string, string> = {};

type Listed = { name?: string; url?: string; url_resolved?: string; countrycode?: string; codec?: string; hls?: number; lastcheckok?: number; votes?: number };

async function listed(call: string): Promise<Listed[]> {
  for (const m of MIRRORS) {
    try {
      const r = await fetch(`https://${m}.api.radio-browser.info/json/stations/byname/${encodeURIComponent(call)}?hidebroken=true&limit=30`, {
        headers: { "user-agent": AGENT, accept: "application/json" },
        signal: AbortSignal.timeout(5000),
      });
      if (r.ok) return (await r.json()) as Listed[];
    } catch {
      // The next mirror.
    }
  }
  return [];
}

/** True when an address answers with sound. Only the headers are read. */
async function plays(url: string) {
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), 5000);
  try {
    const r = await fetch(url, { headers: { "user-agent": AGENT, range: "bytes=0-" }, redirect: "follow", signal: stop.signal });
    return r.ok && r.url.startsWith("https:") && /^(audio\/|application\/ogg)/i.test(r.headers.get("content-type") ?? "") && !/mpegurl|scpls/i.test(r.headers.get("content-type") ?? "");
  } catch {
    return false;
  } finally {
    clearTimeout(t);
    stop.abort();
  }
}

async function find(s: Station): Promise<{ url: string | null; tried: string[] }> {
  const word = new RegExp(`\\b${s.call}\\b`, "i");
  const found = (await listed(s.call))
    .filter((x) => (x.countrycode ?? "US") === "US" && x.lastcheckok !== 0 && !x.hls && word.test(x.name ?? "") && !/\bHD ?[234]\b/i.test(x.name ?? ""))
    .sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0))
    .flatMap((x) => [x.url_resolved, x.url])
    .filter((u): u is string => !!u)
    // A secure page may only play a secure stream: many answer on both.
    .map((u) => u.replace(/^http:/, "https:"));
  const urls = [...new Set(found)].filter((u) => URL.canParse(u) && !/\.(m3u8?|pls)(\?|$)/i.test(u)).slice(0, 4);
  const good = await Promise.all(urls.map(plays));
  const i = good.indexOf(true);
  return { url: i < 0 ? null : urls[i]!, tried: urls };
}

export const Route = createFileRoute("/api/radio")({
  server: {
    handlers: {
      GET: async () => {
        if (!kept || kept.until < Date.now()) {
          const dial = STATIONS.filter((s) => s.inCar);
          const got = await Promise.all(dial.map(find));
          const streams: Record<string, string> = {};
          const tried: Record<string, string[]> = {};
          dial.forEach((s, i) => {
            const g = got[i]!;
            if (g.url) last[s.id] = streams[s.id] = g.url;
            else {
              tried[s.id] = g.tried;
              // One missed answer is not a station off the air: the car tries it and says so if it is.
              if (last[s.id]) streams[s.id] = last[s.id]!;
            }
          });
          const ok = Object.keys(streams).length > 0;
          // A station that is listed but did not answer is asked again soon.
          const sure = ok && Object.values(tried).every((t) => !t.length);
          kept = { until: Date.now() + (sure ? GOOD_FOR : BAD_FOR), sure, value: { ok, streams, tried } };
        }
        return Response.json(kept.value, { headers: { "cache-control": !kept.value.ok ? "no-store" : kept.sure ? "public, max-age=300, s-maxage=1800" : "public, max-age=60, s-maxage=120" } });
      },
    },
  },
});
