import { useEffect, useState } from 'react';
import * as THREE from 'three';
import type { Material } from '../model/types';

/**
 * Procedurális textúrák (nincs szükség képfájlra). A 2. lépésben az anyagkezelőben
 * saját fotó-textúrát is lehet majd feltölteni; addig ezek adják a látványt.
 * Egy textúra 600 × 600 mm felületet fed le.
 */
export const TEXTURE_MM = 600;

const cache = new Map<string, THREE.CanvasTexture>();

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function shade(hex: string, amount: number): string {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amount)));
  return `#${c.getHexString()}`;
}

function drawWood(ctx: CanvasRenderingContext2D, size: number, color: string, seed: number) {
  const r = rng(seed);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  // Erezet: függőleges, enyhén hullámzó csíkok. A hullámok periódusa a textúra
  // magasságának egész osztója, és a széleken átfutó csíkok a másik oldalon
  // folytatódnak, így a textúra varratmentesen ismétlődik.
  const TAU = Math.PI * 2;
  for (let i = 0; i < 170; i++) {
    const x = r() * size;
    const w = 0.5 + r() * 2.4;
    const amp = 1.5 + r() * 7;
    const k1 = 1 + Math.floor(r() * 3);
    const k2 = 3 + Math.floor(r() * 4);
    const phase = r() * TAU;
    const dark = r() < 0.65;
    ctx.strokeStyle = shade(color, dark ? -0.05 - r() * 0.09 : 0.03 + r() * 0.05);
    ctx.globalAlpha = 0.2 + r() * 0.4;
    ctx.lineWidth = w;
    for (const dx of [-size, 0, size]) {
      ctx.beginPath();
      for (let y = 0; y <= size; y += 4) {
        const xx = x + dx + Math.sin((y / size) * TAU * k1 + phase) * amp + Math.sin((y / size) * TAU * k2) * amp * 0.2;
        if (y === 0) ctx.moveTo(xx, y);
        else ctx.lineTo(xx, y);
      }
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function drawNoise(ctx: CanvasRenderingContext2D, size: number, color: string, seed: number, strength: number, dots: number) {
  const r = rng(seed);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < dots; i++) {
    ctx.globalAlpha = 0.08 + r() * 0.25;
    ctx.fillStyle = shade(color, (r() - 0.5) * strength);
    const s = 1 + r() * (strength > 0.2 ? 6 : 2);
    ctx.fillRect(r() * size, r() * size, s, s);
  }
  ctx.globalAlpha = 1;
}

const images = new Map<string, HTMLImageElement | 'loading' | 'error'>();
const waiters = new Map<string, Set<() => void>>();

/** Fotó-textúra betöltése; amíg nem érkezik meg, null (addig a procedurális minta látszik). */
export function useTextureImage(url: string | null | undefined): HTMLImageElement | null {
  const [, force] = useState(0);
  useEffect(() => {
    if (!url) return;
    const st = images.get(url);
    if (st instanceof HTMLImageElement || st === 'error') return;
    const cb = () => force((n) => n + 1);
    if (!waiters.has(url)) waiters.set(url, new Set());
    waiters.get(url)!.add(cb);
    if (!st) {
      images.set(url, 'loading');
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        images.set(url, img);
        waiters.get(url)?.forEach((f) => f());
      };
      img.onerror = () => {
        images.set(url, 'error');
        waiters.get(url)?.forEach((f) => f());
      };
      img.src = url;
    }
    return () => {
      waiters.get(url)?.delete(cb);
    };
  }, [url]);
  const st = url ? images.get(url) : undefined;
  return st instanceof HTMLImageElement ? st : null;
}

const photoCache = new Map<string, THREE.Texture>();

function photoTexture(url: string, img: HTMLImageElement): THREE.Texture {
  const hit = photoCache.get(url);
  if (hit) return hit;
  const tex = new THREE.Texture(img);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  photoCache.set(url, tex);
  return tex;
}

export function baseTexture(m: Material): THREE.CanvasTexture {
  const key = `${m.id}|${m.color}|${m.texture}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const seed = hashStr(m.id);
  if (m.texture === 'wood') drawWood(ctx, size, m.color, seed);
  else if (m.texture === 'stone') drawNoise(ctx, size, m.color, seed, 0.35, 9000);
  else drawNoise(ctx, size, m.color, seed, 0.04, 3000);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  cache.set(key, tex);
  return tex;
}

/**
 * Lapra méretezett textúra. A doboz fő lapján a textúra valós léptékű, az erezet
 * pedig a lap hossza mentén fut (vízszintes lapon az x tengely mentén).
 */
export function panelTexture(
  m: Material,
  size: [number, number, number],
  seedOffset = '',
  image: HTMLImageElement | null = null,
): THREE.Texture {
  const usePhoto = m.texture === 'photo' && m.textureUrl && image;
  const base = usePhoto ? photoTexture(m.textureUrl!, image!) : baseTexture(m.texture === 'photo' ? { ...m, texture: 'solid' } : m);
  // A minta valós mérete: fotónál a megadott szélesség (a magasság a kép arányából), egyébként 600 mm.
  const tw = usePhoto ? m.textureSize || 600 : TEXTURE_MM;
  const th = usePhoto ? tw * (image!.height / image!.width) : TEXTURE_MM;
  const tex = base.clone();
  tex.needsUpdate = true;
  const [sx, sy, sz] = size;
  const min = Math.min(sx, sy, sz);
  let u: number;
  let v: number;
  let rotate = false;
  if (min === sz) {
    u = sx;
    v = sy;
  } else if (min === sx) {
    u = sz;
    v = sy;
  } else {
    u = sx;
    v = sz;
    rotate = true;
  }
  tex.center.set(0.5, 0.5);
  // Lapról lapra eltolt minta, hogy a frontok ne legyenek egyformák.
  const h = hashStr(`${sx}|${sy}|${sz}|${seedOffset}`);
  tex.offset.set((h % 997) / 997, ((h >>> 10) % 991) / 991);
  if (rotate) {
    tex.rotation = Math.PI / 2;
    tex.repeat.set(v / tw, u / th);
  } else {
    tex.repeat.set(u / tw, v / th);
  }
  return tex;
}
