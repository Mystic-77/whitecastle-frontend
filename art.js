// Original, procedurally drawn SVG art (no publisher assets). Everything returns an SVG string.
const PLAYER_HEX = { red: '#c8453b', blue: '#3b78c4', yellow: '#dcae2c', green: '#4a9f58' };
const DIE_STYLE = {
  coral: { fill: '#e2674d', pip: '#fff4ec', edge: '#a8412e' },
  black: { fill: '#2a2a32', pip: '#f2f2f2', edge: '#0d0d12' },
  white: { fill: '#f3ecdc', pip: '#2a2a32', edge: '#b9ae93' },
  green: { fill: '#8fc24a', pip: '#1f2d10', edge: '#5b8a1f' },
};
// A label turns on the native hover tooltip (<title>) and an accessible name.
const svg = (inner, vb = '0 0 24 24', cls = 'ic', label = '') =>
  `<svg class="${cls}" viewBox="${vb}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${label ? `<title>${label}</title>` : ''}${inner}</svg>`;

const NAMES = {
  coin: 'Coins', seal: 'Daimyo Seals', food: 'Food', iron: 'Iron', mop: 'Mother-of-Pearl',
  cp: 'Clan Points', influence: 'Influence (Passage of Time)', any: 'Any resource of your choice (food, iron or mother-of-pearl)',
  chasen: 'Chasen (tea whisk)', geisha: 'Geisha',
  courtier: 'Courtier', warrior: 'Warrior', gardener: 'Gardener', well: 'The Well', lantern: 'Lantern reward', favor: 'Daimyo favor',
};

const ICONS = {
  coin: '<circle cx="12" cy="12" r="10" fill="#d9a63a" stroke="#8a6414" stroke-width="1.5"/><rect x="8.5" y="8.5" width="7" height="7" fill="#2b2418"/>',
  seal: '<circle cx="12" cy="12" r="10" fill="#e8742a" stroke="#9a4410" stroke-width="1.5"/>' +
    [0, 72, 144, 216, 288].map((a) => `<ellipse cx="12" cy="6.8" rx="2.6" ry="3.6" fill="#fbe3c2" transform="rotate(${a} 12 12)"/>`).join('') +
    '<circle cx="12" cy="12" r="2" fill="#9a4410"/>',
  food: '<path d="M2.5 11h19a9.5 9 0 0 1-19 0z" fill="#efe1c0" stroke="#8a7a52" stroke-width="1.4"/><path d="M5 11c1-4 4-6 7-6s6 2 7 6z" fill="#fffaf0" stroke="#8a7a52" stroke-width="1"/>',
  iron: '<path d="M2 7h15c0 3 3 3 5 2-1 3-4 4-7 4v2h3v3H6v-3h3v-2C5 13 3 10 2 7z" fill="#7d8794" stroke="#39414c" stroke-width="1.3"/>',
  mop: '<path d="M12 3C6 3 2.5 8 2.5 13.5c0 4 4 7.5 9.5 7.5s9.5-3.500 9.500-7.500C21.500 8 18 3 12 3z" fill="#e8ecf4" stroke="#7c87a0" stroke-width="1.4"/><path d="M12 4v16M8 5.500c-2 3-2 9 .5 14.500M16 5.500c2 3 2 9-.5 14.500" stroke="#9aa5bd" stroke-width="1" fill="none"/>',
  cp: '<path d="M12 21 3 9c5-7 13-7 18 0z" fill="#d8463a" stroke="#7a1d16" stroke-width="1.3"/><path d="M12 21 8 8M12 21l4-13M12 21V6" stroke="#f4b2a4" stroke-width="1"/>',
  influence: '<circle cx="12" cy="12" r="10" fill="#2f8f95" stroke="#175a5e" stroke-width="1.4"/><path d="M5 15c4-1 6-5 8-8 1 3 3 5 6 6-4 0-6 2-9 5 0-2-2-3-5-3z" fill="#f3f7f7"/>',
  any: '<circle cx="7" cy="12" r="4.500" fill="#efe1c0"/><circle cx="17" cy="9" r="4.500" fill="#7d8794"/><circle cx="14" cy="17" r="4.500" fill="#e8ecf4"/>',
  chasen: '<path d="M12 2c-2 0-3 1-3 3v5c0 2 1 3 3 3s3-1 3-3V5c0-2-1-3-3-3z" fill="#c8a36a" stroke="#6b4f22" stroke-width="1.2"/><path d="M7 12c-2 3-2 6 0 9M10 13c-1 3-1 5 0 8M14 13c1 3 1 5 0 8M17 12c2 3 2 6 0 9" stroke="#7fae3f" stroke-width="1.6" fill="none" stroke-linecap="round"/>',
  geisha: meepleInner('#d46a9a'),
  courtier: meepleInner('#3b78c4'),
  warrior: meepleInner('#c8453b'),
  gardener: meepleInner('#4a9f58'),
  well: '<circle cx="12" cy="12" r="10" fill="#3e8fb8" stroke="#1d5978" stroke-width="1.4"/><ellipse cx="12" cy="13" rx="6" ry="3" fill="#bfe6f5"/><path d="M6 6h12" stroke="#f4f1e6" stroke-width="2"/>',
  lantern: '<path d="M9 2h6v2H9zM7 4h10l1 4v8l-1 4H7l-1-4V8z" fill="#f0c24a" stroke="#7b5a0c" stroke-width="1.3"/><path d="M9 8h6v8H9z" fill="#fff0b8"/>',
  favor: '<path d="M12 2l2.800 6 6.200.8-4.600 4.300 1.200 6.400L12 16.400 6.400 19.500l1.200-6.400L3 8.800 9.200 8z" fill="#f0c24a" stroke="#7b5a0c" stroke-width="1.2"/>',
};

function meepleInner(fill) {
  return `<path d="M12 2.500a3.500 3.500 0 0 1 1.800 6.500c3 .8 5.200 3 6.200 6.500l-3.200.8-.8-2.200V21H8V14.100l-.8 2.200L4 15.500c1-3.500 3.200-5.700 6.200-6.500A3.500 3.500 0 0 1 12 2.500z" fill="${fill}" stroke="rgba(0,0,0,.55)" stroke-width="1.200"/>`;
}

const icon = (k, cls = 'ic') => svg(ICONS[k] || ICONS.favor, '0 0 24 24', cls, NAMES[k] || k);
const meeple = (playerColor, cls = 'ic', label = `${playerColor} clan member`) => svg(meepleInner(PLAYER_HEX[playerColor] || '#888'), '0 0 24 24', cls, label);

const PIPS = {
  1: [[12, 12]], 2: [[7, 7], [17, 17]], 3: [[7, 7], [12, 12], [17, 17]],
  4: [[7, 7], [17, 7], [7, 17], [17, 17]], 5: [[7, 7], [17, 7], [12, 12], [7, 17], [17, 17]],
  6: [[7, 6.500], [17, 6.500], [7, 12], [17, 12], [7, 17.500], [17, 17.500]],
};
function die(color, value, cls = 'die') {
  const s = DIE_STYLE[color];
  const pips = (PIPS[value] || []).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.100" fill="${s.pip}"/>`).join('');
  return svg(`<rect x="1.500" y="1.500" width="21" height="21" rx="4.500" fill="${s.fill}" stroke="${s.edge}" stroke-width="1.500"/>${pips}`, '0 0 24 24', cls, `${color} die showing ${value}`);
}
const dieTile = (color) => svg(`<rect x="2" y="2" width="20" height="20" rx="3" fill="${DIE_STYLE[color].fill}" opacity=".9" stroke="${DIE_STYLE[color].edge}" stroke-width="1.500"/><rect x="7" y="7" width="10" height="10" rx="2" fill="none" stroke="${DIE_STYLE[color].pip}" stroke-width="1.400"/>`, '0 0 24 24', 'ic tile', `${color} die tile: a ${color} die uses this action`);

// deterministic pseudo-random so generated scenery is stable between renders
function prng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// Wide banner: layered mountains + a tiered white castle + drifting cherry blossom petals
function bannerArt() {
  const r = prng(77);
  const petals = Array.from({ length: 34 }, () => {
    const x = r() * 900, y = r() * 150, s = 2 + r() * 3, a = r() * 360;
    return `<ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" rx="${s}" ry="${(s * .6).toFixed(1)}" fill="#f5bfd0" opacity="${(.5 + r() * .5).toFixed(2)}" transform="rotate(${a.toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)})"/>`;
  }).join('');
  const roof = (cx, y, w, h) => `<path d="M${cx - w} ${y} Q${cx - w * .45} ${y - h * .2} ${cx} ${y - h} Q${cx + w * .45} ${y - h * .2} ${cx + w} ${y} Z" fill="#3b4256" stroke="#20242f" stroke-width="1.500"/>`;
  const tier = (cx, y, w, h) => `<rect x="${cx - w}" y="${y}" width="${w * 2}" height="${h}" fill="#f7f4ea" stroke="#c9c2ac"/>${roof(cx, y, w + 14, 18)}`;
  const castle =
    `<path d="M300 150 L330 128 H570 L600 150 Z" fill="#8b8f99"/>` +
    tier(450, 96, 78, 32) + tier(450, 64, 60, 32) + tier(450, 36, 42, 28) +
    `<rect x="358" y="104" width="24" height="24" fill="#f7f4ea" stroke="#c9c2ac"/>${roof(370, 104, 30, 14)}` +
    `<rect x="518" y="104" width="24" height="24" fill="#f7f4ea" stroke="#c9c2ac"/>${roof(530, 104, 30, 14)}`;
  return `<svg class="banner" viewBox="0 0 900 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#24304a"/><stop offset="1" stop-color="#d9b7a6"/></linearGradient></defs>
    <rect width="900" height="160" fill="url(#sky)"/>
    <circle cx="170" cy="56" r="26" fill="#f6ecd2" opacity=".9"/>
    <path d="M0 130 L90 80 L170 120 L270 70 L360 125 L520 95 L640 120 L740 78 L900 128 V160 H0z" fill="#3a4663" opacity=".8"/>
    <path d="M0 150 L120 112 L240 140 L380 118 L520 145 L700 112 L900 146 V160 H0z" fill="#2a3249"/>
    ${castle}${petals}</svg>`;
}

// Soft repeating pattern used behind cards (seigaiha-like waves), as a data-URI for CSS
function waveBg(color = '#ffffff', opacity = 0.05) {
  const arcs = [14, 10, 6].map((rad) => `<circle cx="20" cy="40" r="${rad}" fill="none" stroke="${color}" stroke-opacity="${opacity * 2}"/>`).join('') +
    [14, 10, 6].map((rad) => `<circle cx="0" cy="20" r="${rad}" fill="none" stroke="${color}" stroke-opacity="${opacity * 2}"/><circle cx="40" cy="20" r="${rad}" fill="none" stroke="${color}" stroke-opacity="${opacity * 2}"/>`).join('');
  const s = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40">${arcs}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
}
