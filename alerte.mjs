// Envoie les nouvelles offres du jour sur la chaîne Telegram, après la mise en ligne. Sans TELEGRAM_JETON ni TELEGRAM_CANAL, ne fait rien.
// Usage : node alerte.mjs            (après node build.mjs)
//         node alerte.mjs --premier  (« oui » si aucune collecte n'a encore eu lieu aujourd'hui : un seul message par jour)
import { readFile } from 'node:fs/promises';
const lire = async (p) => JSON.parse(await readFile(new URL(p, import.meta.url), 'utf8')), auj = new Date().toISOString().slice(0, 10);
export const premier = (etat, j) => !Object.values(etat).some((e) => e.ok && e.le === j);
export async function envoyer(texte, { jeton, canal }) {
  const r = await fetch(`https://api.telegram.org/bot${jeton}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: canal, text: texte.replace(/\*/g, ''), link_preview_options: { is_disabled: true } }), signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`Telegram : HTTP ${r.status}`); // jamais l'adresse : elle contient le jeton
}
if (import.meta.main ?? process.argv[1]?.endsWith('alerte.mjs')) {
  if (process.argv.includes('--premier')) console.log(premier(await lire('data/etat.json'), auj) ? 'oui' : 'non');
  else {
    const { TELEGRAM_JETON: jeton, TELEGRAM_CANAL: canal, SITE_URL } = process.env;
    const { aAnnoncer, bilan } = await import('./lib/alerte.mjs');
    const l = aAnnoncer(await lire('public/offres.json'), auj), texte = bilan(l, auj, (SITE_URL ?? (await lire('config/site.json')).url).replace(/\/$/, ''));
    if (!texte) console.log('Aucune nouvelle offre à annoncer.');
    else if (!jeton || !canal) console.log(`Telegram non réglé. Message prêt (${l.length} offres) :\n\n${texte}`);
    else { try { await envoyer(texte, { jeton, canal }); console.log(`Annonce envoyée : ${l.length} offres.`); } catch (e) { console.error(e.name === 'TimeoutError' ? 'Telegram : pas de réponse' : e.message.replaceAll(jeton, '…')); process.exitCode = 1; } }
  }
}
