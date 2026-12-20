/* Görsel efektler: konfeti ve kısa titreşim. Hareket azaltma tercihine uyar. */
export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function confetti(canvas, colors = ['#ef4444', '#60a5fa', '#fbbf24', '#34d399', '#ffffff']) {
  if (!canvas || reducedMotion()) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth; const h = canvas.clientHeight;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const c = canvas.getContext('2d'); c.scale(dpr, dpr);
  const parts = [];
  for (let i = 0; i < 140; i++) {
    const side = i % 2 ? -1 : 1; // iki alt köşeden içeri doğru
    parts.push({
      x: side > 0 ? w * 0.15 : w * 0.85, y: h * 0.75,
      vx: side * (Math.random() * 5 + 1.5), vy: -(Math.random() * 10 + 8),
      r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3, s: Math.random() * 6 + 4,
      col: colors[i % colors.length], shape: i % 3,
    });
  }
  const t0 = performance.now();
  canvas.hidden = false;
  function frame(t) {
    const el = t - t0;
    c.clearRect(0, 0, w, h);
    for (const p of parts) {
      p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.fillStyle = p.col; c.globalAlpha = Math.max(0, 1 - el / 2600);
      if (p.shape === 0) c.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      else if (p.shape === 1) { c.beginPath(); c.arc(0, 0, p.s / 3, 0, Math.PI * 2); c.fill(); }
      else { c.beginPath(); c.moveTo(0, -p.s / 2); c.lineTo(p.s / 2, p.s / 2); c.lineTo(-p.s / 2, p.s / 2); c.fill(); }
      c.restore();
    }
    if (el < 2600) requestAnimationFrame(frame); else { c.clearRect(0, 0, w, h); canvas.hidden = true; }
  }
  requestAnimationFrame(frame);
}

export function buzz(ms = 12) { try { if (navigator.vibrate && !reducedMotion()) navigator.vibrate(ms); } catch (_) { /* */ } }
