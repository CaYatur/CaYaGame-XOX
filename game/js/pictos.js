/* Kip simgeleri (SVG). Renkler temadan gelir (style.css: pic-*). */
const X = (x, y, s, cls = 'pic-x') => `<path class="${cls}" d="M${x - s} ${y - s} L${x + s} ${y + s} M${x + s} ${y - s} L${x - s} ${y + s}"/>`;
const O = (x, y, r, cls = 'pic-o') => `<circle class="${cls}" cx="${x}" cy="${y}" r="${r}"/>`;
const grid3 = '<path class="pic-grid" d="M23 6 V58 M41 6 V58 M6 23 H58 M6 41 H58"/>';

function dots(n, marks) {
  const step = 56 / n; let s = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const key = r + ',' + c; const m = marks[key];
    const x = 4 + step * (c + 0.5); const y = 4 + step * (r + 0.5);
    if (m === 'x') s += `<circle class="pic-dot-x" cx="${x}" cy="${y}" r="${step * 0.36}"/>`;
    else if (m === 'o') s += `<circle class="pic-dot-o" cx="${x}" cy="${y}" r="${step * 0.36}"/>`;
    else s += `<circle class="pic-mini" cx="${x}" cy="${y}" r="${step * 0.16}"/>`;
  }
  return s;
}

export function picto(v) {
  let body = '';
  if (v === 'classic') body = grid3 + X(14.5, 14.5, 5) + O(32, 32, 6) + X(49.5, 49.5, 5) + O(49.5, 14.5, 6);
  else if (v === 'fading') body = grid3 + X(14.5, 14.5, 5, 'pic-x pic-fade') + X(32, 32, 5) + X(49.5, 14.5, 5) + O(14.5, 49.5, 6) + O(49.5, 49.5, 6);
  else if (v === 'big') body = dots(7, { '1,1': 'x', '2,2': 'x', '3,3': 'x', '4,4': 'x', '2,4': 'o', '3,4': 'o', '4,2': 'o', '1,3': 'o' });
  else if (v === 'five') body = dots(11, { '2,5': 'x', '3,5': 'x', '4,5': 'x', '5,5': 'x', '6,5': 'x', '4,4': 'o', '5,6': 'o', '3,6': 'o', '6,4': 'o', '7,7': 'o' });
  else if (v === 'ultimate') {
    for (let b = 0; b < 9; b++) {
      const x = 5 + (b % 3) * 19; const y = 5 + Math.floor(b / 3) * 19;
      body += `<rect class="pic-mini${b === 4 ? ' on' : ''}" x="${x}" y="${y}" width="16" height="16" rx="4"/>`;
    }
    body += X(13, 13, 4) + O(51, 13, 4.5) + X(32, 51, 4) + `<circle class="pic-dot-x" cx="30" cy="30" r="1.8"/><circle class="pic-dot-o" cx="35" cy="34" r="1.8"/>`;
  }
  return `<svg viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`;
}

export const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="star" d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"/></svg>';
