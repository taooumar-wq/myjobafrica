// Message quotidien des nouvelles offres, prêt pour WhatsApp ou Telegram.
import { PORTEE, dateFr, lieu } from '../public/commun.js';
const veille = (j) => new Date(Date.parse(j) - 864e5).toISOString().slice(0, 10);
/** Offres à annoncer le jour `j` : celles lues le matin même, et celles du relevé de la veille, fait après l'envoi. */
export const aAnnoncer = (offres, j) => offres.filter((o) => (o.id.startsWith('sel-') ? o.aj === veille(j) : o.aj === j) && (!o.fin || o.fin > j));
/** Choix varié : une offre par employeur et par pays d'abord, les plus longues à préparer avant les plus pressées. */
export function choisir(offres, n = 10) {
  const vus = new Map(), rang = (o) => { const k = o.o, r = vus.get(k) ?? 0; vus.set(k, r + 1); return r; };
  return [...offres].sort((a, b) => (b.type === 'emploi') - (a.type === 'emploi') || (b.fin ?? '').localeCompare(a.fin ?? '')).map((o) => [rang(o), o]).sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]);
}
export function bilan(offres, j, site, max = 3800) {
  if (!offres.length) return '';
  const n = offres.length, tete = `*${n} nouvelle${n > 1 ? 's' : ''} offre${n > 1 ? 's' : ''} en Afrique, ${dateFr(j)}*\n`, pied = `\nToutes les nouveautés : ${site}/nouveautes/\nMyJobAfrica ne demande jamais d'argent.`;
  let t = tete;
  for (const o of choisir(offres)) {
    const l = `\n• ${o.t}\n${o.o}, ${lieu(o)}${PORTEE[o.po] ? `, ${PORTEE[o.po][1].toLowerCase()}` : ''}${o.fin ? `, jusqu'au ${dateFr(o.fin).replace(/ \d{4}$/, '')}` : ''}\n${site}/offre/${o.slug}/\n`;
    if (t.length + l.length + pied.length > max) break;
    t += l;
  }
  return t + pied;
}
