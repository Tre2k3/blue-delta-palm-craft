import type { Game } from "../game";
import type { HeadsetHud } from "../xr/headset";

/** Into VR, on to the table in AR, or back out: only on a device that can. */
export function HeadsetButtons({ game, headset, className }: { game: Game; headset: HeadsetHud | null; className: string }) {
  if (!headset) return null;
  if (headset.on)
    return (
      <button data-xr-leave className={`sr-btn sr-btn-gold ${className}`} onClick={() => game.headset.stop()}>
        Leave {headset.on === "vr" ? "VR" : "AR"}
      </button>
    );
  return (
    <>
      {headset.can.vr && (
        <button data-xr-vr className={`sr-btn sr-btn-gold ${className}`} onClick={() => void game.headset.start("vr")}>
          Play in VR
        </button>
      )}
      {headset.can.ar && (
        <button data-xr-ar className={`sr-btn sr-btn-gold ${className}`} onClick={() => void game.headset.start("ar")}>
          Memphis on your table (AR)
        </button>
      )}
    </>
  );
}

/** In AR: put the city down, pick it up, make it bigger. In VR there is nothing to do but look. */
export function HeadsetBar({ game, headset }: { game: Game; headset: HeadsetHud }) {
  if (headset.on !== "ar") return null;
  const btn = "sr-btn sr-btn-ghost px-3 py-2 text-xs";
  return (
    <div data-xr-bar className="pointer-events-auto absolute inset-x-0 bottom-24 z-30 flex justify-center gap-2 px-3">
      {headset.placing ? (
        <button data-xr-place className="sr-btn sr-btn-green px-6 py-3" onClick={() => game.headset.place()}>
          Set Memphis down here
        </button>
      ) : (
        <>
          <button className={btn} onClick={() => game.headset.lift()}>
            Move it
          </button>
          <button className={btn} aria-label="Closer in" onClick={() => game.headset.resize(-1)}>
            Closer
          </button>
          <button className={btn} aria-label="More of the city" onClick={() => game.headset.resize(1)}>
            More city
          </button>
          <button className={btn} onClick={() => game.headset.stop()}>
            Leave AR
          </button>
        </>
      )}
    </div>
  );
}
