import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { photo } from "../gfx/photo";
import { tex } from "../gfx/tex";

/**
 * What the two groceries share, outside and in: their signs, and the baskets and carts people
 * carry round them.
 */

/** Seessel's own round badge. A little wider than it is tall. */
export const BADGE = 1024 / 860;
export const seesselsBadge = () => photo("seessels-logo", { repeat: false, fill: "#ffffff", aniso: 8 });

/** The white star running ahead of BIG STAR in fat slanted capitals, cut out on clear. 4 by 1. */
export const bigStarSign = (() => {
  let t: THREE.CanvasTexture | null = null;
  return () =>
    (t ??= tex(
      1280,
      320,
      (g, w, h) => {
        g.clearRect(0, 0, w, h);
        g.fillStyle = "#ffffff";
        // The star leans the way it is going, one arm stretched out in front of the letters.
        g.save();
        g.translate(170, h / 2 + 14);
        g.transform(1, 0, -0.16, 1, 0, 0);
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const r = i % 2 ? 62 : i === 2 ? 172 : 150;
          g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        g.closePath();
        g.fill();
        g.restore();
        g.save();
        g.transform(1, 0, -0.2, 1, 0, 0);
        g.textBaseline = "middle";
        g.lineJoin = "round";
        g.strokeStyle = "#ffffff";
        g.lineWidth = 12;
        let px = 230;
        const font = () => (g.font = `900 ${px}px "Arial Black", "Archivo Black", Arial, Helvetica, sans-serif`);
        font();
        while (g.measureText("BIG STAR").width > w - 380) {
          px -= 4;
          font();
        }
        g.fillText("BIG STAR", 350, h / 2 + 26);
        g.strokeText("BIG STAR", 350, h / 2 + 26);
        g.restore();
      },
      { repeat: false, aniso: 8 },
    ));
})();

const bar = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
let basket: THREE.BufferGeometry | null = null;
/** A hand basket, base at the origin, long way across. */
export function basketGeo() {
  if (basket) return basket;
  const parts: THREE.BufferGeometry[] = [bar(0.34, 0.012, 0.22, 0, 0, 0)];
  for (const y of [0.05, 0.1, 0.15])
    for (const s of [-1, 1]) {
      parts.push(bar(0.36, y > 0.12 ? 0.022 : 0.012, 0.012, 0, y, s * 0.115));
      parts.push(bar(0.012, y > 0.12 ? 0.022 : 0.012, 0.24, s * 0.18, y, 0));
    }
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) parts.push(bar(0.01, 0.15, 0.01, -0.15 + i * 0.075, 0.075, s * 0.115));
  parts.push(new THREE.TorusGeometry(0.16, 0.009, 8, 24, Math.PI).translate(0, 0.15, 0));
  return (basket = mergeGeometries(parts.map((p) => p.toNonIndexed())));
}

let cart: { wire: THREE.BufferGeometry; paint: THREE.BufferGeometry } | null = null;
/** A shopping cart, wheels at the origin, going +Z. The wire of it, and the painted handle and wheels. */
export function cartGeo() {
  if (cart) return cart;
  const wire: THREE.BufferGeometry[] = [];
  const paint: THREE.BufferGeometry[] = [];
  const rail = (y: number, w: number, z0: number, z1: number, t = 0.018) => {
    for (const s of [-1, 1]) wire.push(bar(t, t, z1 - z0, (s * w) / 2, y, (z0 + z1) / 2));
    wire.push(bar(w, t, t, 0, y, z0), bar(w, t, t, 0, y, z1));
  };
  rail(0.52, 0.42, -0.34, 0.34);
  for (const y of [0.62, 0.72, 0.82]) rail(y, 0.47, -0.38, 0.4, 0.011);
  rail(0.93, 0.5, -0.4, 0.43, 0.022);
  for (let i = 0; i <= 8; i++) {
    const z = -0.36 + i * 0.09;
    wire.push(bar(0.42, 0.01, 0.01, 0, 0.52, z));
    for (const s of [-1, 1]) wire.push(bar(0.01, 0.42, 0.01, s * 0.235, 0.725, z));
  }
  for (let i = 0; i <= 5; i++) for (const z of [-0.38, 0.4]) wire.push(bar(0.01, 0.42, 0.01, -0.2 + i * 0.08, 0.725, z));
  rail(0.18, 0.4, -0.36, 0.36, 0.024);
  for (const s of [-1, 1]) {
    wire.push(bar(0.024, 0.8, 0.024, s * 0.22, 0.56, -0.38), bar(0.024, 0.36, 0.024, s * 0.2, 0.35, 0.2));
    for (const z of [-0.32, 0.32]) paint.push(new THREE.CylinderGeometry(0.065, 0.065, 0.035, 12).rotateZ(Math.PI / 2).translate(s * 0.2, 0.065, z));
  }
  paint.push(bar(0.54, 0.04, 0.04, 0, 1, -0.44));
  const one = (a: THREE.BufferGeometry[]) => mergeGeometries(a.map((p) => (p.index ? p.toNonIndexed() : p)));
  return (cart = { wire: one(wire), paint: one(paint) });
}

/** A basket, or a cart, ready to carry. */
export function carrier(kind: "basket" | "cart", color: number) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.45, emissive: color, emissiveIntensity: 0.14 });
  if (kind === "basket") g.add(new THREE.Mesh(basketGeo(), paint));
  else {
    const c = cartGeo();
    g.add(new THREE.Mesh(c.wire, new THREE.MeshStandardMaterial({ color: 0xc4cad2, roughness: 0.35, emissive: 0x9aa2ac, emissiveIntensity: 0.18 })), new THREE.Mesh(c.paint, paint));
  }
  return g;
}
