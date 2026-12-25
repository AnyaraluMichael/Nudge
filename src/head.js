// Michael's own face, from his pixel artwork: 34 by 40 cells. The eyes are drawn on top, so they can look anywhere.
const ROWS = [".............KKKKKK...............", "...........KKMMMMMMK..K...........", "..........KMMKKKKMMDK..K..........", ".........KMKKLLLLKKMMK.K..........", ".........KKDLLLMLDKMMK.MK.........", ".....K....KMMMMMMMMKMKKMK.........", ".....KK..KDDDMMMMMMKDKMK..........", ".....KMK.KDDDDMMDDDKKMMK..........", "......KMKKKDDDDDDDKKMMKKKK........", "......KKMMKKDDDDDKKDDDMMMMKK......", ".......KKDDKKKKKKKKKKDDKKKKMK.....", "...KKKKMMMDDKKMLLLLKKKKK....K.....", "..KMMMMMMDKKKMKKKMMLMKMMK.........", ".KKKKDDDKKMKKMMLKKMMMLKMMK....K...", ".K..KKKKKMMKMMMLLKMMMMMDMMKKKK....", ".....KKMMMDKMMMMLLKMMMMDMMKMMK....", "...KKKMMLMDKMMMMMMKDMMDKMMMKKK....", "..KMDKMMLMDKMMDMMMKDDMDDMMMKKKKK..", ".KMDKKMMLMDDDMDDDDKDDDDDDMDMKMMMK.", "KKKKKMDMMMDDKKDDDDDKKKKKDDDMKKKKK.", "K..KMMDDMMKDDKKDDDDKLLLKDDDDKK..K.", "...KMMDDDMDKDDKKKKKMMMMLKKDDKKK...", "..KKMMMDKDDKKDDKKKMDKMMMLLKDKDK...", "..KKDMDDKKKDKKDKKKMKKKMMMLKDKDKK..", ".KDKDDDDDKKKKKKKKKKKTKKMMLKKDDKMKK", ".KKKDDDKKKKSSSSKKKSSTTTMMMKKDKKKK.", ".K.KKKDDKSSSSSSSSSSSSTTKMMKDDK....", "...KDDKKKSSSSSSSSSSSSSTKMMKKKK....", "...KKKKKSSSSSSSSSSSSSSTKMMKKKKK...", "....KKKKKSSSSSSSSSSSSSTKMMKLKKK...", "...KKSSKKSSSSSSSSSSSSSTKMMKSSK....", "...KDSOOKSSSSSSSSSSSSSTKMMKTSK....", "...KDSYYKSSSSSSSSSSSSSTKMMKTSK....", "....KTYYKSSSSSSSSSSSSSTKMMTSKK....", ".....KOTKSSSSSSSSSSSSSTKMMTK......", "......KKKSSSSSSSSSSSSSTKMMK.......", ".........KKSSSSSSSSSSSKKDK........", "..........KKTSSSSSSSTKKKDK........", ".............KKKKKKK...KK.........", ".......................K.........."];
const PAL = { K: '#0e0e0e', D: '#2c272e', M: '#3c363c', L: '#544c54', S: '#ffb079', T: '#f08f58', W: '#fff', G: '#beb8c0', B: '#4a302a', O: '#c87800', Y: '#ffc800' };
/* x and y from -2 to 2: the pupils go first, and further out the whole face turns that way */
function cells(x, y, shut) {
  const t = ROWS.map((r) => [...r]), ix = Math.sign(x), iy = Math.sign(y), fx = Math.abs(x) > 1 ? 2 * ix : 0, fy = Math.abs(y) > 1 ? iy : 0;
  const q = (r, c, v) => { r += fy; c += fx; if (/[ST]/.test(ROWS[r]?.[c] || '')) t[r][c] = v; };
  for (const [x0, s] of [[10, 1], [22, -1]]) { // outer corner of each eye, and which way the nose is
    for (const [r, n] of [[29, 0], [29, 1], [29, 2], [29, 3], [30, 2], [30, 3], [30, 4]]) q(r, x0 - 1 + (s < 0 ? 2 : 0) + s * n, 'K');
    if (shut) { for (let n = 0; n < 5; n++) q(n % 4 ? 34 : 33, x0 + s * n, 'K'); continue; }
    for (let n = -1; n < 5; n++) q(n < 0 ? 32 : 31, x0 + s * n, 'K');
    const c = x0 + 2 * s + ix;
    for (let r = 32; r < 35; r++) for (let n = 0; n < 5; n++) { if (r === 34 && !n) continue; const k = x0 + s * n, iris = Math.abs(k - c) < 2; q(r, k, iris ? (r - iy < 34 ? 'K' : 'B') : r === 32 && !n ? 'G' : 'W'); }
    q(iy > 0 ? 33 : 32, c, 'W'); if (iy > 0) for (let n = 0; n < 5; n++) q(32, x0 + s * n, 'K'); if (iy < 0) for (let n = 1; n < 5; n++) q(34, x0 + s * n, 'W');
  }
  return t;
}
export const HW = 36, HH = 42;
export function paint(g, u, x = 0, y = 0, shut = false, edge = '#8b8b94') { // u: pixels per cell. A thin line around him, so dark hair shows on black
  const t = cells(x, y, shut); g.clearRect(0, 0, HW * u, HH * u);
  if (edge) { g.fillStyle = edge; t.forEach((r, j) => r.forEach((v, i) => { if (v !== '.') { g.fillRect(i * u, (j + 1) * u, 3 * u, u); g.fillRect((i + 1) * u, j * u, u, 3 * u); } })); }
  t.forEach((r, j) => r.forEach((v, i) => { if (v !== '.') { g.fillStyle = PAL[v]; g.fillRect((i + 1) * u, (j + 1) * u, u, u); } }));
}
