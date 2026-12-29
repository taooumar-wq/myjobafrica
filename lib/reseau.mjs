// Lecture polie : un robot nommé, un délai entre deux requêtes d'un même site, trois essais au plus.
import { readFileSync } from 'node:fs';
import tls from 'node:tls';

// Le serveur de l'UEMOA n'envoie pas le certificat intermédiaire de son autorité (Sectigo). On l'ajoute, comme le font les navigateurs :
// la vérification reste complète, jusqu'à la racine Sectigo reconnue par Node.
if (tls.setDefaultCACertificates) tls.setDefaultCACertificates([...tls.getCACertificates('default'), readFileSync(new URL('../config/certificats.pem', import.meta.url), 'utf8')]);

export const AGENT = 'Mozilla/5.0 (compatible; MyJobAfricaBot/1.0)';
const dernier = new Map();
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
/** `delai` : attente entre deux lectures du site. `post` : champs d'un formulaire public. `pause` : attente de base après un refus temporaire. */
export async function lire(url, { delai = 700, json = false, post = null, pause = 8000 } = {}) {
  const hote = new URL(url).host;
  for (let essai = 1; ; essai++) {
    const attente = (dernier.get(hote) ?? 0) + delai - Date.now();
    if (attente > 0) await dormir(attente);
    dernier.set(hote, Date.now());
    let demande = 0; // attente demandée par le site, en secondes
    try {
      const r = await fetch(url, { headers: { 'user-agent': AGENT, accept: json ? 'application/json' : 'text/html,application/xml', ...(post ? { 'x-requested-with': 'XMLHttpRequest' } : {}) }, ...(post ? { method: 'POST', body: new URLSearchParams(post) } : {}), signal: AbortSignal.timeout(30000) });
      if (r.ok) return json ? await r.json() : await r.text();
      // Page « prouvez que vous êtes humain » : le site ne veut pas de robot pour l'instant. On s'arrête là, sans réessayer ni changer d'outil.
      if (r.headers.get('cf-mitigated') === 'challenge') throw Object.assign(new Error('contrôle anti-robot'), { status: 429, final: true });
      demande = Number(r.headers.get('retry-after')) || 0;
      // Un refus (401, 403, 404, 410) est une réponse : on n'insiste pas.
      if (![429, 500, 502, 503, 504].includes(r.status) || essai === 3 || demande > 300) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status, final: true });
    } catch (e) { if (e.final || essai === 3) throw e; }
    await dormir(Math.max(pause * essai, demande * 1000));
  }
}
