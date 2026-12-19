// Hạt khối vuông và cú bẹp rồi bật lại. Tắt hết khi máy bật giảm chuyển động.
export const itDong = () => matchMedia("(prefers-reduced-motion:reduce)").matches;

interface Hat { x: number; y: number; vx: number; vy: number; c: number; m: string; t: number; d: number }
let ds: Hat[] = [], truoc = 0, cv: HTMLCanvasElement | null = null;

export const MAU = {
  kip: ["#1d6a44", "#6fc294", "#a9d1b8", "#14502f"],
  tre: ["#e2907c", "#b23f2a", "#eeaa99"],
  nut: ["#7fd3a2", "#f0f5ef", "#3e8f62"],
  gap: ["#f07a5c", "#ffd0bf", "#a93a22"],
  thuong: ["#62ac86", "#b9ecce", "#2c6c4d"],
};

function khung(n: number) {
  const g = cv?.getContext("2d");
  if (!g || !cv) return;
  const dt = Math.max(0, Math.min(0.032, (n - truoc) / 1000));
  truoc = n;
  g.clearRect(0, 0, cv.width, cv.height);
  ds = ds.filter((p) => (p.t += dt) < p.d);
  for (const p of ds) {
    p.vy += 1100 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    g.globalAlpha = Math.min(1, (p.d - p.t) * 5);
    g.fillStyle = p.m;
    g.fillRect(Math.round(p.x), Math.round(p.y), p.c, p.c);
  }
  if (ds.length) requestAnimationFrame(khung);
  else { cv.remove(); cv = null; }
}

export function no(x: number, y: number, mau: readonly string[], n = 18, luc = 1) {
  if (itDong()) return;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, v = (140 + Math.random() * 260) * luc;
    ds.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: 4 + Math.floor(Math.random() * 3) * 3, m: mau[i % mau.length]!, t: 0, d: 0.45 + Math.random() * 0.35 });
  }
  if (cv) return;
  cv = Object.assign(document.createElement("canvas"), { width: innerWidth, height: innerHeight, className: "hat" });
  cv.setAttribute("aria-hidden", "true");
  document.body.append(cv);
  truoc = performance.now();
  requestAnimationFrame(khung);
}
export const noTu = (e: Element, mau: readonly string[], n = 30, luc = 1.2) => {
  const r = e.getBoundingClientRect();
  no(r.left + r.width / 2, r.top, mau, n, luc);
};

export const nay = (e: Element | null | undefined, k = 1) => {
  if (!e || itDong()) return;
  e.animate([
    { transform: "none" }, { transform: `scale(${1 + 0.05 * k},${1 - 0.2 * k})`, offset: 0.2 },
    { transform: `scale(${1 - 0.02 * k},${1 + 0.12 * k})`, offset: 0.5 }, { transform: `scale(${1 + 0.01 * k},${1 - 0.04 * k})`, offset: 0.75 },
    { transform: "none" },
  ], { duration: 380, easing: "ease-out" });
};
