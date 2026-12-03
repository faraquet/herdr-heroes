const palette = [
  "#48bfe8", "#eebc48", "#b684ed", "#48c8a1", "#ec84b8", "#7f9df4",
  "#bbd75b", "#ed985c", "#79d7cf", "#d2b9ee", "#e6d387", "#89bd84",
];

function bannerColor(index) {
  if (index < palette.length) return palette[index];
  const rgb = Math.imul(index - palette.length + 1, 0x9e3779) >>> 0;
  const r = 72 + ((rgb >>> 16) & 127);
  const g = 96 + ((rgb >>> 8) & 127);
  const b = 88 + (rgb & 127);
  return `#${[r, g, b].map(c => c.toString(16).padStart(2, "0")).join("")}`;
}

export function assignHeroColors(crew, previous) {
  const next = {};
  const used = new Set();
  for (const { address } of crew) {
    if (previous[address]) {
      next[address] = previous[address];
      used.add(next[address]);
    }
  }
  let index = 0;
  for (const { address } of crew) {
    if (next[address]) continue;
    let color;
    do { color = bannerColor(index++); } while (used.has(color));
    next[address] = color;
    used.add(color);
  }
  return Object.keys(previous).length === crew.length && crew.every(a => previous[a.address] === next[a.address])
    ? previous : next;
}
