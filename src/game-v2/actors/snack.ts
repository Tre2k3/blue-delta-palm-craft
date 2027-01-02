import * as THREE from "three";
import type { Card } from "./card";

/** Off the counter at the picture house, and in somebody's hands. */
export type Snack = "popcorn" | "drink" | "both";

const pictures = new Map<Snack, THREE.Texture>();

/** A striped tub and a cup with a straw, in the outline everything else has. */
function picture(what: Snack) {
  let t = pictures.get(what);
  if (t) return t;
  const c = document.createElement("canvas");
  c.width = c.height = 160;
  const g = c.getContext("2d")!;
  g.lineWidth = 6;
  g.lineJoin = g.lineCap = "round";
  g.strokeStyle = "#15110f";
  const tub = (x: number) => {
    g.fillStyle = "#ffe9a8";
    for (const [a, b, r] of [[-24, 52, 14], [-6, 42, 16], [14, 44, 15], [28, 54, 13], [2, 56, 16]] as const) {
      g.beginPath();
      g.arc(x + a, b, r, 0, Math.PI * 2);
      g.stroke();
      g.fill();
    }
    g.beginPath();
    g.moveTo(x - 40, 62);
    g.lineTo(x + 40, 62);
    g.lineTo(x + 29, 146);
    g.lineTo(x - 29, 146);
    g.closePath();
    g.fillStyle = "#fff6e4";
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = "#d2232c";
    for (let i = -2; i <= 2; i += 2) g.fillRect(x + i * 15 - 7, 60, 14, 90);
    g.restore();
    g.stroke();
  };
  const cup = (x: number) => {
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(x + 2, 52);
    g.lineTo(x + 10, 16);
    g.stroke();
    g.lineWidth = 4;
    g.strokeStyle = "#ffffff";
    g.stroke();
    g.lineWidth = 6;
    g.strokeStyle = "#15110f";
    g.fillStyle = "#1f8a48";
    g.beginPath();
    g.moveTo(x - 24, 60);
    g.lineTo(x + 24, 60);
    g.lineTo(x + 17, 146);
    g.lineTo(x - 17, 146);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.roundRect(x - 28, 50, 56, 13, 5);
    g.fill();
    g.stroke();
  };
  if (what === "popcorn") tub(80);
  else if (what === "drink") cup(80);
  else {
    tub(50);
    cup(124);
  }
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  pictures.set(what, t);
  return t;
}

export function snackSprite() {
  return new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, alphaTest: 0.4 }));
}

/** Held out front, where it is hidden by whoever has it when they are seen from behind. Up for a bite now and then. */
export function holdSnack(s: THREE.Sprite, what: Snack | null, card: Card, camera: THREE.Vector3, tint: THREE.Color, time: number, sat = false) {
  s.visible = false;
  if (!what || !card.group.visible) return;
  const g = card.group.position;
  const dx = camera.x - g.x;
  const dz = camera.z - g.z;
  const d = Math.hypot(dx, dz) || 1;
  if (Math.cos(card.heading - Math.atan2(dx, dz)) < -0.2) return;
  s.visible = true;
  s.material.map = picture(what);
  s.material.color.copy(tint);
  const k = card.height / 1.8;
  const bite = Math.max(0, Math.sin(time * 1.3)) ** 8 * 0.16;
  s.scale.setScalar((what === "both" ? 0.44 : 0.38) * k);
  s.position.set(g.x + (dx / d) * 0.16, g.y + card.height * (sat ? 0.44 : 0.42) + bite, g.z + (dz / d) * 0.16);
}
