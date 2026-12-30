// Relevé des employeurs dont le site refuse les robots (HCR, Fondation Gates, BAD, ACTED). Les postes sont trouvés par un moteur de recherche,
// notés dans un fichier JSON, puis vérifiés ici avant d'entrer dans data/selection.json. Usage : node releve.mjs trouvailles.json
// Une trouvaille : { employeur, titre, url, pays: ["ML"], ville?, fin?: "2027-01-10", pub?, grade?, contrat?, type?, x?, langues?, resume?, conditions?, portee?: "nat"|"int" }
// Date ambiguë (« 03/01/2027 » : 3 janvier ou 1er mars) : pas de `fin`, mais dateDouteuse: "03/01/2027". L'offre reste en ligne avec un avertissement.
import { readFile, writeFile } from 'node:fs/promises';
import { PAR_ISO, simple } from './lib/pays.mjs';
import * as L from './lib/lecture.mjs';

export const EMPLOYEURS = {
  HCR: { nom: 'HCR', f: 'onu', hotes: [/^unhcr\.wd3\.myworkdayjobs\.com$/] },
  Gates: { nom: 'Fondation Gates', f: 'ong', hotes: [/^gatesfoundation\.wd1\.myworkdayjobs\.com$/] },
  BAD: { nom: 'Banque africaine de développement', f: 'reg', hotes: [/^www\.afdb\.org$/] },
  ACTED: { nom: 'ACTED', f: 'ong', hotes: [/^www\.acted\.org$/] },
};
const RELAIS = { 'www.unjobnet.org': 'UNjobnet', 'untalent.org': 'UNtalent', 'www.impactpool.org': 'Impactpool', 'reliefweb.int': 'ReliefWeb' };
export const SANS_NOUVELLE = 14; // jours : une offre sans date limite disparaît si aucun relevé ne la retrouve
const AVIS = "L'annonce indique comme date limite";
const LANGUES = ['fr', 'en', 'pt', 'ar', 'es', 'sw', 'am', 'rw', 'so', 'ti', 'om', 'rn', 'ha', 'ln'];
const jour = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);
const court = (v, n) => { const t = L.texte(v ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n).replace(/\s+\S*$/, '')}…` : t; };
const plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);

/** Transforme une trouvaille en offre, ou dit pourquoi elle est refusée. */
export function verifier(b, auj) {
  const e = EMPLOYEURS[b?.employeur];
  if (!e) return { refus: 'employeur inconnu' };
  let u; try { u = new URL(b.url); } catch { return { refus: 'adresse illisible' }; }
  const relais = RELAIS[u.host];
  if (u.protocol !== 'https:' || !(relais || e.hotes.some((h) => h.test(u.host)))) return { refus: 'adresse hors des sites admis' };
  if (/FormerStaff|TempInviteOnly/.test(u.pathname)) return { refus: 'poste interne' };
  const t = court(b.titre, 130), p = [...new Set(b.pays ?? [])].filter((c) => PAR_ISO[c]);
  if (t.length < 4 || L.interne(t)) return { refus: 'titre absent ou poste interne' };
  if (!p.length) return { refus: 'hors Afrique ou pays absent' };
  const doute = /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(b.dateDouteuse ?? '') ? b.dateDouteuse : '', fin = doute ? null : jour(b.fin), pub = jour(b.pub);
  if (b.fin && !fin && !doute) return { refus: 'date limite illisible' };
  if (fin && (fin < auj || fin > plus(auj, 365))) return { refus: 'date limite passée ou trop lointaine' };
  if (!fin && pub && pub < plus(auj, -60)) return { refus: 'ancienne et sans date limite' };
  const g = L.grade(String(b.grade ?? '').trim().replace(/^(GS?|P|D|NO)\s?-?\s?([A-E\d])$/i, (_, a, n) => `${a}-${n}`.toUpperCase())) ?? '', ref = u.pathname.match(/_([A-Z]+\d+)(?:-\d+)?$/)?.[1] ?? u.pathname.match(/-(\d{4,})\/?$/)?.[1] ?? `${t} ${b.ville ?? p[0]}`;
  const e2 = L.eligibilite({ titre: t, grade: g, pays: p });
  return { offre: {
    id: `sel-${b.employeur}-${simple(ref).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)}`.toLowerCase(), t, o: e.nom, f: e.f, type: ['emploi', 'consultance', 'stage'].includes(b.type) ? b.type : L.type(t, b.contrat ?? ''),
    g, ct: court(b.contrat, 40), v: p.length > 1 ? '' : court(b.ville, 30), p, fin, pub, m: L.metiers(t), x: Number.isInteger(b.x) && b.x > 0 && b.x <= 15 ? b.x : null,
    l: Array.isArray(b.langues) && b.langues.length ? b.langues.filter((l) => LANGUES.includes(l)) : null, e: e2, po: ['nat', 'int'].includes(b.portee) ? b.portee : L.portee({ titre: t, grade: g, e: e2, pays: p }), u: u.href, r: relais ?? '', d: court(b.resume, 300), dl: 'fr', c: court(`${doute ? `${AVIS} ${doute}, sans dire si le jour vient en premier : postulez sans attendre. ` : ''}${b.conditions ?? ''}`, 420), vu: auj,
  } };
}
const sommaire = (o) => [simple(o.t).replace(/[^a-z0-9]/g, ''), o.o, simple(o.v), [...o.p].sort()].join('|');
const reference = (o) => o.u.match(/_([A-Z]+\d+)(?:-\d+)?$/)?.[1] ?? null;
/** Ajoute ou met à jour, sans doublon, puis retire ce qui est clos ou n'a plus été retrouvé. */
export function fusionner(selection, nouvelles, auj) {
  const out = selection.map((o) => ({ ...o })), bilan = { ajoutees: 0, confirmees: 0, retirees: 0 };
  for (const n of nouvelles) {
    const v = out.find((o) => o.id === n.id || (reference(n) && reference(o) === reference(n)) || sommaire(o) === sommaire(n));
    if (!v) { out.push({ ...n, aj: auj }); bilan.ajoutees++; continue; }
    bilan.confirmees++;
    v.vu = auj; if (n.fin) v.fin = n.fin;
    if (n.c.startsWith(AVIS)) { v.fin = null; if (!v.c.startsWith(AVIS)) v.c = `${n.c.split('attendre.')[0]}attendre. ${v.c}`.trim(); } else if (n.fin && v.c.startsWith(AVIS)) v.c = v.c.split('attendre.').slice(1).join('attendre.').trim();
    if (v.r && !n.r) { v.u = n.u; v.r = ''; }
    for (const k of ['g', 'ct', 'v', 'd', 'c', 'x', 'l', 'e', 'pub', 'po']) if (!v[k] && n[k]) v[k] = n[k];
  }
  const garde = out.filter((o) => (o.fin ? o.fin >= auj : !o.vu || o.vu >= plus(auj, -SANS_NOUVELLE)));
  bilan.retirees = out.length - garde.length;
  return { selection: garde, bilan };
}
if (import.meta.main ?? process.argv[1]?.endsWith('releve.mjs')) {
  const F = new URL('data/selection.json', import.meta.url), auj = new Date().toISOString().slice(0, 10);
  const lus = JSON.parse(await readFile(process.argv[2], 'utf8')).map((b) => ({ b, ...verifier(b, auj) }));
  for (const { b, refus } of lus) if (refus) console.log(`Refusée (${refus}) : ${b?.titre ?? '?'}`);
  const bonnes = lus.filter((x) => x.offre).map((x) => x.offre), r = fusionner(JSON.parse(await readFile(F, 'utf8')), bonnes, auj);
  await writeFile(F, `[\n${r.selection.map((o) => JSON.stringify(o)).join(',\n')}\n]\n`);
  const par = Object.fromEntries(Object.values(EMPLOYEURS).map((e) => [e.nom, r.selection.filter((o) => o.o === e.nom).length]));
  await writeFile(new URL('data/releve.json', import.meta.url), `${JSON.stringify({ le: auj, ...r.bilan, enLigne: par }, null, 2)}\n`);
  console.log(JSON.stringify({ ...r.bilan, enLigne: par }));
}
