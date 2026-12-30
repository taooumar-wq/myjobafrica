// Collecte quotidienne : lit chaque source, normalise, met à jour data/offres.json. Usage : node collecte.mjs [id de source…]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { LECTEURS } from './sources/index.mjs';
import { PAR_ISO, simple } from './lib/pays.mjs';
import * as L from './lib/lecture.mjs';
import { archiver } from './lib/archive.mjs';

const FICHIER = new URL('data/offres.json', import.meta.url), ETAT = new URL('data/etat.json', import.meta.url), CLOSES = new URL('data/closes.json', import.meta.url);
const HORS = new URL('data/ignorees.json', import.meta.url); // annonces déjà lues et hors sujet (autre continent, interne) : inutile de les rouvrir chaque jour
const json = async (u, d) => { try { return JSON.parse(await readFile(u, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return d; throw e; } };
const CACHE = new URL('.cache/', import.meta.url); // annonces brutes, jamais publiées : --rejouer les relit sans toucher aux sites
const aujourdhui = new Date().toISOString().slice(0, 10);
const RELIRE = 7; // jours avant de relire une fiche déjà connue

export function normaliser(b, s) {
  const pays = congo([...new Set((b.pays ?? []).filter((c) => PAR_ISO[c]).map((c) => (c === 'CG' && s.congo) || c))], `${b.titre} ${b.lieu ?? ''}`);
  if (!b.titre || !pays.length || L.interne(b.titre)) return null;
  const titre = L.texte(b.titre).replace(/\s+/g, ' ').trim();
  const g = L.grade(b.grade ?? '') ?? L.grade(titre) ?? L.grade(b.contrat ?? '');
  const d = L.extrait(b.corps, b.secours);
  const lieu = L.texte(b.lieu ?? '').replace(/\s*\((RB|CO|SO|FO|ACO|MCO)\)/g, '');
  const ville = pays.length > 1 ? '' : villeDuTitre(lieu) || villeDuTitre(titre) || lieu.split(',')[0].trim();
  const e = L.eligibilite({ titre, corps: b.corps, grade: g ?? '', pays }) ?? (b.local ? { k: 'seul', pays, res: true, regle: 1 } : s.e ?? null);
  return {
    id: `${s.id}-${b.ref}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 90), t: titreNet(titre), o: b.org ?? s.nom, f: s.famille, type: L.type(titre, b.contrat),
    g: g ?? '', ct: CONTRATS.find(([r]) => r.test(simple(b.contrat ?? '')))?.[1] ?? '', v: ville && !L.date(ville) && ville.length < 30 && !/^(city|remote|flexible|any)/i.test(ville) && !Object.values(PAR_ISO).some((p) => p.noms.includes(simple(ville))) ? ville : '',
    p: pays, fin: b.fin ?? null, pub: b.pub ?? null, m: L.metiers(titreNet(titre), b.appoint), x: L.experience(b.corps), l: L.langues(b.corps),
    e, po: L.portee({ titre, corps: b.corps, contrat: b.contrat, grade: g ?? '', e, pays }), u: b.url, r: '', d, dl: L.langueDe(d),
  };
}
// Certains portails donnent le code de la RD Congo à des postes de Brazzaville : entre les deux Congo, la ville citée décide.
function congo(pays, texte) {
  if (pays.length !== 1 || !['CD', 'CG'].includes(pays[0])) return pays;
  const cite = ['CD', 'CG'].filter((c) => PAR_ISO[c].villes.some((v) => simple(texte).includes(v)));
  return cite.length === 1 ? cite : pays;
}
const CONTRATS = [[/fixed.?term|\bcdd\b|contractuel/, 'Durée déterminée'], [/temporary|short.?term|special short/, 'Temporaire'], [/\bintern(ship)?s?\b|\bstage\b/, 'Stage'], [/consult/, 'Consultance'], [/permanent|regular|continuing|indefinite|\bcdi\b|fonctionnaire/, 'Longue durée'], [/ungraded|ica|psa|unops/, 'Contrat de service'], [/full.?time/, 'Temps plein']];
// « Partnerships Specialist (P-3), TA (364 days), #140004, Kinshasa, DRC » devient « Partnerships Specialist ».
export function titreNet(t) {
  const n = t.replace(/^\s*(?:appel [àa] candidatures?\s*[:–-]\s*)?recrutement d.une?(?:\(e\)|[.·]e)?\s+(\p{L})/iu, (_, c) => c.toUpperCase()).replace(/^\s*UN ?Women\s*[:–-]\s*/i, '').replace(/^\s*(?:re-?advert\w*|(?:inter)?national position|expedited|réannonce|vacancy)\s*[:–-]\s*/i, '').replace(/\s*(?:\((?:P|G|NO)\)\s*)?[-–]\s*call for applications?.*$/i, '').replace(/,\s*\d+\s*(?:months?|mois|days|jours)\b.*$/i, '').replace(/\s*[,(–-]*\s*#\s?\d{4,}.*$/, '').replace(/[,\s(–-]+(?:(?:(?:P|D|G|GS|IPSA|NPSA|IICA|LICA)-?\s?\d{1,2}|NO-?\s?[A-E\d])\b).*$/, '').replace(/\s*\((P|G|NO|OS|U)\)\s*$/, '').replace(/\s*[([]\s*(?:open to|ouvert|fixed|nationals? only|re-?advert).*$/i, '').replace(/\s*\((?:\d{5,}|\d{1,2})\)/g, '').replace(/\s*[([](?:fixed[- ]term|[FHMX/ ]{3,}|re-?publication)[)\]]/gi, '').replace(/\s+republication$/i, '').replace(/^\d{3}-\d{2}-\d{4}\/\s*GD-\w+\/\s*/i, '').replace(/[\s,–:-]+$/, '').replace(/^[A-Z/ ]{8,}$/, (c) => c[0] + c.slice(1).toLowerCase()).trim();
  const r = majuscules(n.length >= 4 ? n : t);
  return r.length > 130 ? `${r.slice(0, 130).replace(/\s+\S*$/, '')}…` : r;
}
// « CONSULTANT(E) EXPERT(E) NATIONAL(E) » se lit mal : tout en capitales devient une phrase normale.
const majuscules = (t) => { const l = t.replace(/[^\p{L}]/gu, ''), M = l.replace(/[^\p{Lu}]/gu, ''); return l.length > 14 && M.length / l.length > 0.75 ? t[0] + t.slice(1).toLowerCase() : t; };
function villeDuTitre(t) {
  const s = simple(t);
  for (const p of Object.values(PAR_ISO)) for (const v of p.villes) if (new RegExp(`(?<![a-z])${v.replace(/[-' ]/g, "[-' ]")}(?![a-z])`).test(s)) return VILLES_FR[v] ?? v.replace(/(^|[\s'-])\w/g, (c) => c.toUpperCase());
  return '';
}
const VILLES_FR = { 'addis ababa': 'Addis-Abeba', "n'djamena": "N'Djamena", ndjamena: "N'Djamena", 'n djamena': "N'Djamena", yaounde: 'Yaoundé', lome: 'Lomé', mogadishu: 'Mogadiscio', cairo: 'Le Caire', algiers: 'Alger', abeche: 'Abéché', bouake: 'Bouaké', 'dar es salaam': 'Dar es Salaam' };

async function principal() {
  const sources = await json(new URL('config/sources.json', import.meta.url)), rejouer = process.argv.includes('--rejouer'), choix = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  await mkdir(CACHE, { recursive: true });
  const avant = await json(FICHIER, []), etat = await json(ETAT, {}), ignorees = await json(HORS, {});
  // Second horaire de la journée : il ne sert que si le premier a été sauté.
  if (process.argv.includes('--si-besoin') && sources.some((s) => etat[s.id]?.ok && etat[s.id].le === aujourdhui)) { console.log('Déjà lu aujourd’hui.'); return; }
  const par = Map.groupBy(avant, (o) => o.s);
  const lues = await Promise.all(sources.map(async (s) => {
    const anciennes = par.get(s.id) ?? [];
    if (choix.length && !choix.includes(s.id)) return anciennes;
    const parRef = new Map(anciennes.map((o) => [o.ref, o]));
    const limite = new Date(Date.now() - (s.relire ?? RELIRE) * 864e5).toISOString().slice(0, 10);
    const connus = new Set([...anciennes.filter((o) => o.lu > limite).map((o) => o.ref), ...(ignorees[s.id] ?? [])]);
    try {
      const cache = new URL(`${s.id}.json`, CACHE), garde = await json(cache, []);
      const brutes = rejouer ? garde : await LECTEURS[s.lecteur](s, connus);
      if (!rejouer) { const g = new Map(garde.map((b) => [b.ref, b])); await writeFile(cache, JSON.stringify(brutes.map((b) => (b.connu ? g.get(b.ref) ?? b : b)))); }
      // Une source qui répond « zéro » d'un coup est presque toujours en panne : on garde ses offres.
      if (!brutes.length && anciennes.length > 3 && !s.peutEtreVide) throw new Error('aucune annonce reçue');
      const rejets = [];
      let offres = brutes.map((b) => {
        const vieux = parRef.get(b.ref);
        if (b.connu) { if (!vieux && !b.echec) rejets.push(b.ref); return vieux; }
        // Fiche pas encore ouverte : on garde les détails déjà connus, et elle reste à lire (`lu` vide).
        if (b.bref && vieux?.lu) return vieux;
        const n = normaliser(b, s);
        if (!n) rejets.push(b.ref);
        return n && { ...n, s: s.id, ref: b.ref, vu: vieux?.vu ?? aujourdhui, lu: b.bref ? '' : rejouer ? vieux?.lu || aujourdhui : aujourdhui };
      }).filter(Boolean);
      if (s.bilingue) {
        // Même poste publié en français et en anglais, avec deux numéros qui se suivent (écart de 100) : on garde le français.
        const fr = offres.filter((o) => o.dl === 'fr'), double = (o) => o.dl === 'en' && fr.some((f) => f.fin === o.fin && Math.abs(f.ref - o.ref) === 100);
        rejets.push(...offres.filter(double).map((o) => o.ref));
        offres = offres.filter((o) => !double(o));
      }
      if (LECTEURS[s.lecteur].length > 1) ignorees[s.id] = rejets;
      etat[s.id] = { ok: true, le: aujourdhui, recues: brutes.length, afrique: offres.length, ...(brutes.partiel ? { partiel: brutes.partiel } : {}) };
      return offres;
    } catch (e) {
      etat[s.id] = { ...etat[s.id], ok: false, erreur: String(e.message), essai: aujourdhui };
      return anciennes;
    }
  }));
  const toutes = lues.flat().sort((a, b) => a.id.localeCompare(b.id));
  await writeFile(FICHIER, `[\n${toutes.map((o) => JSON.stringify(o)).join(',\n')}\n]\n`);
  const closes = archiver(await json(CLOSES, []), [...avant, ...(await json(new URL('data/selection.json', import.meta.url), []))], new Set(toutes.map((o) => o.id)), aujourdhui);
  await writeFile(CLOSES, `[\n${closes.map((o) => JSON.stringify(o)).join(',\n')}\n]\n`);
  await writeFile(HORS, `${JSON.stringify(ignorees)}\n`);
  await writeFile(ETAT, `${JSON.stringify(etat, null, 2)}\n`);
  for (const s of sources) if (etat[s.id]) console.log(s.nom.padEnd(20), JSON.stringify(etat[s.id]));
  if (sources.every((s) => etat[s.id]?.ok === false)) process.exitCode = 1;
}
if (import.meta.main ?? process.argv[1]?.endsWith('collecte.mjs')) await principal();
