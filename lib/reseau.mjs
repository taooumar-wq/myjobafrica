// Lecture polie : un robot nommé, un délai entre deux requêtes d'un même site, trois essais au plus.
export const AGENT = 'Mozilla/5.0 (compatible; MyJobAfricaBot/1.0)';
const dernier = new Map();
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
export async function lire(url, { delai = 700, json = false } = {}) {
  const hote = new URL(url).host;
  for (let essai = 1; ; essai++) {
    const attente = (dernier.get(hote) ?? 0) + delai - Date.now();
    if (attente > 0) await dormir(attente);
    dernier.set(hote, Date.now());
    try {
      const r = await fetch(url, { headers: { 'user-agent': AGENT, accept: json ? 'application/json' : 'text/html,application/xml' }, signal: AbortSignal.timeout(30000) });
      if (r.ok) return json ? await r.json() : await r.text();
      // Un refus (401, 403, 404, 410) est une réponse : on n'insiste pas.
      if (![429, 500, 502, 503, 504].includes(r.status) || essai === 3) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status, final: true });
    } catch (e) { if (e.final || essai === 3) throw e; }
    await dormir(8000 * essai);
  }
}
