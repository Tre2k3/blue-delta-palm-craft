import type { ButtonHTMLAttributes, ReactNode } from "react";
import { SPEAKERS, type Speaker } from "./lesson";

const HIS = new Set<string>(["flatcap_grandpa", "glasses_backpack_student", "mechanic_coverall_man", "suit_briefcase_man", "denim_photographer", "sunday_suit_elder"]);

/** Head and shoulders out of the game's standing drawing. */
export function Face({ who, size = 64, ring = "#d9ccb0" }: { who: string; size?: number; ring?: string }) {
  return (
    <span className="relative block shrink-0 overflow-hidden rounded-full bg-[#dfe9ec]" style={{ width: size, height: size, boxShadow: `0 0 0 3px ${ring}` }}>
      <img alt="" src={`/game-v2/characters/residents/${HIS.has(who) ? "male" : "female"}-${who}.webp`} className="absolute left-1/2 top-[6%] max-w-none -translate-x-1/2" style={{ height: size * 2.9 }} />
    </span>
  );
}
export const nameOf = (who: Speaker) => SPEAKERS[who];

type B = ButtonHTMLAttributes<HTMLButtonElement> & { look?: "main" | "plain" | "quiet" };
export function Btn({ look = "plain", className = "", ...p }: B) {
  const skin = {
    main: "bg-[#14507a] text-white hover:bg-[#0f3f61]",
    plain: "border border-[#b9a986] bg-[#fffaf0] text-[#14202a] hover:bg-[#f1e7d0]",
    quiet: "text-[#14507a] underline-offset-4 hover:underline",
  }[look];
  return <button {...p} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-base font-semibold disabled:opacity-45 ${skin} ${className}`} />;
}
export const Say = ({ text }: { text: string }) => (
  <>
    {text
      .split(/\n{2,}/)
      .filter((p) => p.trim())
      .map((p, i) => (
        <p key={i} className="mt-3 whitespace-pre-line first:mt-0">
          {p}
        </p>
      ))}
  </>
);
export const H = ({ children, big }: { children: ReactNode; big?: boolean }) => <h2 className={`text-balance font-display leading-[0.95] tracking-wide text-[#14202a] ${big ? "text-5xl sm:text-6xl" : "text-3xl sm:text-4xl"}`}>{children}</h2>;
/** Said on every page: whose this is, and whose it is not. */
export const Whose = () => (
  <p className="text-sm leading-relaxed text-[#4d5a60]">
    Block Lab is an independent demonstration from the makers of the SackReligious Memphis game. It is not made, approved or endorsed by the City of Memphis, Shelby County or the Memphis 3.0 plan. The numbers in the block builder are made simple for teaching and do not predict any real project.
  </p>
);
