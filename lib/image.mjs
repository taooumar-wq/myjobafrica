// Image d'aperçu (1200 × 630) montrée par WhatsApp et les réseaux quand on partage un lien. Composée sans dépendance à partir de lib/planche.bin.
import { readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { crc32, deflate, gunzipSync } from 'node:zlib';
const compresser = promisify(deflate), brut = gunzipSync(readFileSync(new URL('planche.bin', import.meta.url))), n = brut.readUInt32LE(0), P = JSON.parse(brut.subarray(4, 4 + n)), OCTETS = brut.subarray(4 + n);
export const L = 1200, H = 630;
const BLEU = [0, 113, 164], CLAIR = [16, 128, 180], BLANC = [255, 255, 255], OR = [247, 207, 96], ENCRE = [22, 42, 54], CIEL = [205, 232, 245];
const rect = (px, x, y, w, h, c) => { for (let j = Math.max(0, y); j < Math.min(H, y + h); j++) for (let i = Math.max(0, x), k = (j * L + i) * 3; i < Math.min(L, x + w); i++) { px[k++] = c[0]; px[k++] = c[1]; px[k++] = c[2]; } };
/** Lettres connues de la planche : une lettre absente perd son accent, sinon elle disparaît. */
const propre = (t, s) => [...String(t).replace(/\s+/g, ' ').trim()].map((c) => (s.l[c] ? c : [...c.normalize('NFD')].find((x) => s.l[x]) ?? '')).join('');
const largeur = (t, s) => [...t].reduce((a, c) => a + s.l[c][2], 0);
function ecrire(px, t, x, y, style, c) {
  const s = P.styles[style];
  for (const a of propre(t, s)) {
    const [pos, w, av] = s.l[a], x0 = Math.round(x) - 3;
    for (let j = 0; j < s.h; j++) for (let i = 0; i < w; i++) {
      const o = OCTETS[pos + j * w + i], X = x0 + i, Y = y + j; if (!o || X < 0 || X >= L || Y < 0 || Y >= H) continue;
      const k = (Y * L + X) * 3; for (let q = 0; q < 3; q++) px[k + q] += Math.round(((c[q] - px[k + q]) * o) / 255);
    }
    x += av;
  }
  return x;
}
export function couper(t, style, max) {
  const s = P.styles[style], out = ['']; 
  for (const m of propre(t, s).split(' ')) { const e = out.at(-1) ? `${out.at(-1)} ${m}` : m; if (largeur(e, s) <= max || !out.at(-1)) out[out.length - 1] = e; else out.push(m); }
  return out;
}
const raccourcir = (t, style, max) => { const s = P.styles[style]; let r = propre(t, s); if (largeur(r, s) <= max) return r; while (r && largeur(`${r}…`, s) > max) r = r.slice(0, -1); return `${r.replace(/[\s,.]+$/, '')}…`; };
/** `titre`, `sous` (employeur), `pays` : codes des drapeaux, `lieu`, `date`. */
export async function image({ titre, sous = '', pays = [], lieu = '', date = '' }) {
  const px = Buffer.alloc(L * H * 3); rect(px, 0, 0, L, H, BLEU);
  // Bande de losanges, à droite : le motif de la marque.
  for (let y = 0; y < 510; y++) for (let x = 1080; x < L; x++) { const u = Math.abs(((x - 1080) % 60) - 30) + Math.abs((y % 60) - 30); if (u < 9 || (u > 17 && u < 25)) { const k = (y * L + x) * 3; [px[k], px[k + 1], px[k + 2]] = CLAIR; } }
  rect(px, 0, 510, L, 120, OR);
  // Logo
  rect(px, 64, 50, 52, 52, BLANC); for (let j = 0; j < 28; j++) { rect(px, 76, 62 + j, 7, 1, BLEU); rect(px, 97, 62 + j, 7, 1, BLEU); if (j < 20) { rect(px, 76 + Math.round(j * 0.55), 62 + j, 8, 1, BLEU); rect(px, 96 - Math.round(j * 0.55), 62 + j, 8, 1, BLEU); } }
  ecrire(px, 'MyJobAfrica', 134, 52, 'marque', BLANC);
  let style = 'titre', l = couper(titre, style, 960);
  if (l.length > 3) l = couper(titre, style = 'moyen', 960);
  if (l.length > 4) l = couper(titre, style = 'petit', 960);
  if (l.length > 5) l = [...l.slice(0, 4), raccourcir(l.slice(4).join(' '), style, 960)];
  l = l.map((x) => raccourcir(x, style, 990));
  const pas = Math.round(P.styles[style].base * 1.16); let y = 136 + Math.max(0, Math.round((290 - l.length * pas) / 2));
  for (const x of l) { ecrire(px, x, 64, y, style, BLANC); y += pas; }
  if (sous) ecrire(px, raccourcir(sous, 'texte', 960), 64, 440, 'texte', CIEL);
  let x = 64;
  for (const p of pays.slice(0, 3)) { const pos = P.drapeaux.pos[p]; if (pos === undefined) continue; rect(px, x - 2, 544, 68, 52, BLANC); for (let j = 0; j < 48; j++) OCTETS.copy(px, ((546 + j) * L + x) * 3, pos + j * 192, pos + (j + 1) * 192); x += 80; }
  if (x > 64) x += 6;
  const dl = date ? largeur(propre(date, P.styles.texte), P.styles.texte) : 0;
  ecrire(px, raccourcir(lieu, 'texte', L - 64 - x - (dl ? dl + 40 : 0)), x, 547, 'texte', ENCRE); if (date) ecrire(px, date, L - 64 - dl, 547, 'texte', ENCRE);
  return png(px);
}
async function png(px) {
  const t = L * 3, f = Buffer.alloc((t + 1) * H); // filtre « Up » : une ligne identique à la précédente ne coûte presque rien
  for (let y = 0; y < H; y++) { const o = y * (t + 1); f[o] = 2; for (let i = 0; i < t; i++) f[o + 1 + i] = px[y * t + i] - (y ? px[(y - 1) * t + i] : 0); }
  const bloc = (nom, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length); b.write(nom, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
  const e = Buffer.alloc(13); e.writeUInt32BE(L); e.writeUInt32BE(H, 4); e[8] = 8; e[9] = 2;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), bloc('IHDR', e), bloc('IDAT', await compresser(f, { level: 6 })), bloc('IEND', Buffer.alloc(0))]);
}
