/**
 * What is on at the picture house: public-domain films, played from the Internet Archive's own
 * player. `id` is the item there; the server checks each one still answers (see /api/cinema).
 */
export type Film = {
  id: string;
  title: string;
  year: number;
  who: string;
  line: string;
  mins: number;
  hue: [number, number];
  motif: "train" | "cross" | "star" | "horn" | "moon" | "gate" | "mask" | "crown";
  note?: string;
};

/** At the picture house: a seat for one movie, and a popcorn or a drink. */
export const TICKET = 2;
export const SNACK = 2;

export const FILMS: Film[] = [
  { id: "hi_de_ho", title: "Hi-De-Ho", year: 1947, who: "Cab Calloway", line: "Cab plays Cab: night clubs, jealousy, gangsters and a band that never sits down.", mins: 72, hue: [18, 46], motif: "horn" },
  { id: "blood_of_jesus", title: "The Blood of Jesus", year: 1941, who: "Spencer Williams", line: "A Southern spiritual at the crossroads. In the National Film Registry.", mins: 57, hue: [210, 250], motif: "cross" },
  { id: "bronze_buckaroo", title: "The Bronze Buckaroo", year: 1939, who: "Herb Jeffries", line: "The singing cowboy rides out to find a missing friend.", mins: 56, hue: [28, 12], motif: "star" },
  { id: "TheDukeisTops", title: "The Duke Is Tops", year: 1938, who: "Ralph Cooper, Lena Horne", line: "He gives up his own show so she can get to Broadway. Lena Horne's first picture.", mins: 73, hue: [285, 325], motif: "crown" },
  { id: "killer_diller", title: "Killer Diller", year: 1948, who: "Nat King Cole Trio, the Clark Brothers", line: "A whole variety show and a missing magician.", mins: 73, hue: [348, 20], motif: "mask" },
  { id: "withinOurGates1920", title: "Within Our Gates", year: 1920, who: "Oscar Micheaux", line: "The oldest surviving feature by a Black American director. Silent.", mins: 77, hue: [150, 185], motif: "gate" },
  { id: "TheGeneral720p1926", title: "The General", year: 1926, who: "Buster Keaton", line: "One man, one locomotive, and a war going the other way. Silent.", mins: 79, hue: [200, 30], motif: "train" },
  { id: "NightOfTheLivingDead1968-Restored", title: "Night of the Living Dead", year: 1968, who: "Duane Jones", line: "A farmhouse, seven strangers, and something at the door.", mins: 96, hue: [95, 130], motif: "moon", note: "Scary · for grown folks" },
];

/** Free, legal, and not ours to put in a frame: these open in their own tab. */
export const CHANNELS = [
  { id: "tubi", name: "Tubi", line: "Free movies and shows, with ads.", url: "https://tubitv.com/", color: "#7408ff" },
  { id: "pluto", name: "Pluto TV", line: "Free live channels and movies.", url: "https://pluto.tv/", color: "#f5d90a" },
] as const;

export const embedOf = (id: string) => `https://archive.org/embed/${encodeURIComponent(id)}`;

/** A poster of our own for a film. */
export function drawPoster(g: CanvasRenderingContext2D, w: number, h: number, f: Film) {
  const [a, b] = f.hue;
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, `hsl(${a},55%,17%)`);
  sky.addColorStop(0.62, `hsl(${b},68%,44%)`);
  sky.addColorStop(1, `hsl(${b},60%,12%)`);
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h * 0.36;
  const r = w * 0.3;
  const dark = `hsl(${a},50%,9%)`;
  const pale = `hsl(${b},85%,84%)`;
  // Rays behind everything.
  g.save();
  g.translate(cx, cy);
  g.fillStyle = `hsla(${b},90%,72%,0.16)`;
  for (let i = 0; i < 16; i++) {
    g.rotate(Math.PI / 8);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(w * 1.4, -w * 0.12);
    g.lineTo(w * 1.4, w * 0.12);
    g.fill();
  }
  g.restore();
  const disc = (x: number, y: number, rr: number, c: string) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x, y, rr, 0, Math.PI * 2);
    g.fill();
  };
  disc(cx, cy, r, pale);
  g.fillStyle = dark;
  if (f.motif === "cross") {
    g.fillRect(cx - r * 0.09, cy - r * 0.75, r * 0.18, r * 2);
    g.fillRect(cx - r * 0.5, cy - r * 0.3, r, r * 0.18);
  } else if (f.motif === "star") {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const k = i % 2 ? r * 0.34 : r * 0.82;
      g.lineTo(cx + Math.sin((i * Math.PI) / 5) * k, cy - Math.cos((i * Math.PI) / 5) * k);
    }
    g.fill();
  } else if (f.motif === "horn") {
    g.beginPath();
    g.moveTo(cx - r * 1.1, cy + r * 0.5);
    g.lineTo(cx + r * 0.3, cy - r * 0.32);
    g.quadraticCurveTo(cx + r * 0.7, cy - r * 0.7, cx + r * 0.75, cy - r * 0.95);
    g.lineTo(cx + r * 1.15, cy - r * 0.1);
    g.quadraticCurveTo(cx + r * 0.8, cy - r * 0.2, cx + r * 0.42, cy - r * 0.08);
    g.lineTo(cx - r * 1.02, cy + r * 0.66);
    g.fill();
    for (const k of [-0.35, -0.12, 0.11]) g.fillRect(cx + k * r, cy - r * 0.42 - k * r * 0.55, r * 0.09, r * 0.5);
  } else if (f.motif === "crown") {
    g.beginPath();
    for (const [x, y] of [[-0.8, -0.3], [-0.4, 0.12], [0, -0.7], [0.4, 0.12], [0.8, -0.3], [0.62, 0.6], [-0.62, 0.6]] as const) g.lineTo(cx + x * r, cy + y * r);
    g.fill();
  } else if (f.motif === "gate") {
    for (let i = -3; i <= 3; i++) g.fillRect(cx + i * r * 0.36 - r * 0.05, cy - r * (1 - Math.abs(i) * 0.13), r * 0.1, r * 2.4);
    g.fillRect(cx - r * 1.2, cy - r * 0.2, r * 2.4, r * 0.1);
    g.fillRect(cx - r * 1.2, cy + r * 0.95, r * 2.4, r * 0.1);
  } else if (f.motif === "mask") {
    g.beginPath();
    g.ellipse(cx, cy, r * 0.62, r * 0.8, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = pale;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(cx + s * r * 0.26, cy - r * 0.18, r * 0.16, r * 0.09, s * 0.3, 0, Math.PI * 2);
      g.fill();
    }
    g.beginPath();
    g.arc(cx, cy + r * 0.16, r * 0.34, 0.1, Math.PI - 0.1);
    g.fill();
  } else if (f.motif === "train") {
    g.fillRect(cx - r * 1.05, cy - r * 0.15, r * 1.6, r * 0.55);
    g.fillRect(cx - r * 1.15, cy - r * 0.7, r * 0.6, r * 1.1);
    g.fillRect(cx + r * 0.25, cy - r * 0.62, r * 0.2, r * 0.5);
    g.beginPath();
    g.moveTo(cx + r * 0.55, cy + r * 0.4);
    g.lineTo(cx + r * 1, cy + r * 0.66);
    g.lineTo(cx + r * 0.4, cy + r * 0.66);
    g.fill();
    for (const k of [-0.85, -0.35, 0.1, 0.42]) disc(cx + k * r, cy + r * 0.55, r * (k < 0 ? 0.24 : 0.15), dark);
    for (let i = 0; i < 5; i++) disc(cx + r * (0.3 - i * 0.28), cy - r * (0.8 + i * 0.12), r * (0.14 + i * 0.05), "rgba(255,255,255,0.75)");
  } else {
    // A farmhouse against the moon, and hands coming up.
    g.beginPath();
    for (const [x, y] of [[-0.55, 0.95], [-0.55, 0.1], [-0.7, 0.1], [0, -0.5], [0.7, 0.1], [0.55, 0.1], [0.55, 0.95]] as const) g.lineTo(cx + x * r, cy + y * r);
    g.fill();
    g.fillStyle = "#ffd96a";
    g.fillRect(cx - r * 0.13, cy + r * 0.22, r * 0.26, r * 0.28);
    g.fillStyle = dark;
    for (const k of [-1.1, -0.8, 0.85, 1.15]) {
      g.fillRect(cx + k * r - r * 0.05, cy + r * 0.9, r * 0.1, r * 0.7);
      for (let i = -1; i <= 1; i++) g.fillRect(cx + k * r + i * r * 0.05 - r * 0.02, cy + r * 0.72, r * 0.035, r * 0.22);
    }
  }
  const words = (text: string, y: number, size: number, c: string, weight = 900, face = `Impact, "Arial Narrow Bold", "Arial Black", sans-serif`) => {
    g.fillStyle = c;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `${weight} ${size}px ${face}`;
    g.fillText(text, cx, y, w * 0.9);
  };
  const parts = f.title.split(" ");
  const lines: string[] = [""];
  for (const p of parts) {
    const k = lines.length - 1;
    if (lines[k] && (lines[k] + " " + p).length > 13) lines.push(p);
    else lines[k] = lines[k] ? `${lines[k]} ${p}` : p;
  }
  const size = Math.min(w * 0.17, (h * 0.24) / lines.length);
  lines.forEach((t, i) => words(t.toUpperCase(), h * 0.76 + (i - (lines.length - 1) / 2) * size * 1.02, size, "#fff6de"));
  words(f.who.toUpperCase(), h * 0.905, w * 0.05, "#fff6de", 800, "ui-sans-serif, system-ui, sans-serif");
  words(String(f.year), h * 0.95, w * 0.055, pale, 800, "ui-sans-serif, system-ui, sans-serif");
  g.strokeStyle = "rgba(255,246,222,0.6)";
  g.lineWidth = Math.max(1, w * 0.012);
  g.strokeRect(w * 0.03, w * 0.03, w * 0.94, h - w * 0.06);
}
