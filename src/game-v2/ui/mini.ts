/** The size every cabinet's game is drawn at. */
export const W = 480;
export const H = 360;

/** One go on a cabinet with its own screen. */
export type Mini = {
  score: number;
  over: boolean;
  /** Seconds left, or -1 when the game is not on a clock. */
  left: number;
  update(dt: number): void;
  draw(g: CanvasRenderingContext2D): void;
  key?(code: string, down: boolean): void;
  point?(x: number, y: number, kind: "down" | "move" | "up"): void;
  tickets(): number;
};

export const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center") {
  g.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
  g.textAlign = align;
  g.textBaseline = "middle";
  g.fillStyle = color;
  g.fillText(s, x, y);
}
