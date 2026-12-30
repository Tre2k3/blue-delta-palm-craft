import { ExternalLink } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { CinemaReply } from "@/routes/api/cinema";
import type { Game } from "../game";
import { CHANNELS, FILMS, drawPoster, embedOf, type Film } from "../play/films";
import { Sheet } from "./Menus";

function Poster({ f }: { f: Film }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext("2d");
    if (g) drawPoster(g, 300, 450, f);
  }, [f]);
  return <canvas ref={ref} width={300} height={450} className="block w-full rounded-lg" aria-hidden />;
}

/** The bill at the picture house: whole films in the game, and the free streamers a tab away. */
export function PictureScreen({ game }: { game: Game }) {
  const [film, setFilm] = useState<Film | null>(null);
  const [gone, setGone] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    fetch("/api/cinema")
      .then((r) => (r.ok ? (r.json() as Promise<CinemaReply>) : null))
      .then((j) => live && j && setGone(j.gone))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  // The picture has the speakers while it is on.
  useEffect(() => {
    game.webPlay(!!film);
  }, [film, game]);

  if (film)
    return (
      <Sheet title={film.title} sub={`${film.year} · ${film.who} · ${film.mins} min`} onClose={() => game.close()} wide>
        <div className="relative mx-auto flex items-center justify-center overflow-hidden rounded-xl bg-black" style={{ aspectRatio: "4 / 3", maxHeight: "66vh" }}>
          <iframe data-film src={embedOf(film.id)} title={film.title} allow="autoplay; fullscreen" allowFullScreen className="absolute inset-0 h-full w-full border-0" />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <button data-primary className="sr-btn sr-btn-green px-6 py-2.5" onClick={() => setFilm(null)}>
            Pick another
          </button>
          <a className="sr-btn sr-btn-ghost flex items-center gap-2 px-5 py-2.5" href={`https://archive.org/details/${film.id}`} target="_blank" rel="noopener noreferrer">
            Not playing? Open it at the Internet Archive <ExternalLink size={14} />
          </a>
        </div>
      </Sheet>
    );
  return (
    <Sheet title="Now showing" sub="Whole movies, free to watch. Pick one and get comfortable." onClose={() => game.close()} wide>
      <div data-films className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {FILMS.filter((f) => !gone.includes(f.id)).map((f) => (
          <button key={f.id} onClick={() => setFilm(f)} className="flex flex-col rounded-xl border border-white/10 bg-white/5 p-2 text-left hover:border-[#ffd23a]">
            <Poster f={f} />
            <span className="mt-2 text-sm font-extrabold leading-tight text-white">{f.title}</span>
            <span className="text-[11px] font-bold text-[#ffd23a]">
              {f.year} · {f.mins} min{f.note ? ` · ${f.note}` : ""}
            </span>
            <span className="mt-1 text-xs leading-snug text-white/65">{f.line}</span>
          </button>
        ))}
      </div>
      <div className="sr-label mb-2 mt-5">More to watch, free</div>
      <div className="grid gap-3 sm:grid-cols-2">
        {CHANNELS.map((c) => (
          <a key={c.id} data-channel={c.id} href={c.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3 hover:border-white/40">
            <span className="h-11 w-2 shrink-0 rounded" style={{ background: c.color }} />
            <span className="min-w-0 flex-1">
              <span className="block font-extrabold text-white">{c.name}</span>
              <span className="block text-xs text-white/65">{c.line} Opens in a new tab; your game waits here.</span>
            </span>
            <ExternalLink size={16} className="shrink-0 text-white/60" />
          </a>
        ))}
      </div>
    </Sheet>
  );
}
