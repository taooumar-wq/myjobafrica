// Construit le site statique dans public/. Usage : node build.mjs   (BASE=/depot pour une adresse du type exemple.github.io/depot)
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { PAYS, REGIONS, simple } from './lib/pays.mjs';
import { portee, titreCourt } from './lib/lecture.mjs';
import { archiver } from './lib/archive.mjs';
import { image } from './lib/image.mjs';

const ici = (p) => new URL(p, import.meta.url), json = async (p, d) => { try { return JSON.parse(await readFile(ici(p), 'utf8')); } catch (e) { if (e.code === 'ENOENT' && d !== undefined) return d; throw e; } };
const APERCU = process.argv.includes('--apercu');
await rm(ici('public/'), { recursive: true, force: true });
await cp(ici('site/'), ici('public/'), { recursive: true });
await cp(ici('lib/pays.mjs'), ici('public/pays.js')); await cp(ici('lib/metiers.mjs'), ici('public/metiers.js'));
const { FAMILLES, LANGUE, METIERS, PORTEE, TYPES, dateFr, esc, fiche, ic, ligne, liste, nomPays, lieu, ouverte, tableau, vignette } = await import('./public/commun.js');

const site = await json('config/site.json'), sources = await json('config/sources.json'), etat = await json('data/etat.json', {});
const BASE = (process.env.BASE ?? '').replace(/\/$/, ''), URL_SITE = (process.env.SITE_URL ?? site.url).replace(/\/$/, '');
const maintenant = new Date();
const AGE_MAX = 120; // une offre sans date limite disparaît après 120 jours : elle est probablement pourvue
const AGE_MAIN = 14; // relevée par recherche, elle disparaît si aucun relevé ne la retrouve pendant 14 jours

const main = (o) => o.id.startsWith('sel-'), poste = (o) => { const u = new URL(o.u); return `${u.host} ${u.pathname.split('/').filter(Boolean).pop()?.replace(/^.*_/, '').replace(/-\d{1,2}$/, '')}`; };
/** Offres publiables : ouvertes, pas trop vieilles, sans doublon. */
export function publiables(toutes, d = new Date()) {
  const vus = new Set(), limite = (o) => new Date(d - (main(o) ? AGE_MAIN : AGE_MAX) * 864e5).toISOString().slice(0, 10);
  // Même poste relevé à la main et par le robot : on garde le plus complet, c'est-à-dire le robot dès qu'il a lu la fiche.
  const titre = (o) => `${simple(o.o)} ${simple(o.t).replace(/[^a-z0-9]/g, '')} ${[...o.p].sort()} ${simple(o.v)}`;
  const auto = new Map(), doublons = new Set();
  toutes = toutes.map((o) => ({ ...o })); // copie : la date trouvée par recherche complète l'offre du robot sans toucher aux données
  for (const o of toutes) if (!main(o)) { auto.set(titre(o), o); auto.set(poste(o), o); }
  for (const o of toutes) if (main(o)) { const a = auto.get(poste(o)) ?? auto.get(titre(o)); if (!a) continue; if (!a.d) { doublons.add(a); o.u = a.u; } else { doublons.add(o); a.fin ??= o.fin; a.c ||= o.c; } }
  return toutes.filter((o) => {
    if (doublons.has(o) || !ouverte(o, d) || (!o.fin && ((main(o) ? o.vu : o.pub ?? o.vu) ?? '9') < limite(o))) return false;
    const cle = [simple(o.t).replace(/[^a-z0-9]/g, ''), simple(o.o), [...o.p].sort(), simple(o.v), o.fin].join('|');
    return !vus.has(cle) && vus.add(cle);
  });
}
const net = (t, n = 70) => simple(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, n).replace(/-$/, '');
const slug = (o) => `${net(o.t)}-${net(o.v || nomPays(o.p), 24)}-${net(o.id, 90).split('-').at(-1).slice(-10)}`;
const offres = publiables([...(await json('data/offres.json', [])), ...(await json('data/selection.json', []))].map((o) => ({ ...o, t: titreCourt(o), po: o.po ?? portee({ titre: o.t, grade: o.g, e: o.e, pays: o.p }) })), maintenant)
  .map(({ s, ref, vu, lu, ...o }) => ({ r: '', c: '', dl: 'fr', ...o, aj: o.id.startsWith('sel-') ? o.aj ?? null : vu ?? null, slug: slug(o) })); // `aj` : jour d'ajout sur le site
if (!offres.length) throw new Error('Aucune offre à publier : construction arrêtée pour ne pas mettre en ligne un site vide.');
const fin = (o) => o.fin ?? '9999';
offres.sort((a, b) => fin(a).localeCompare(fin(b)) || a.id.localeCompare(b.id));
const compte = (f) => offres.filter(f).length, NB = offres.length, s = (n) => (n > 1 ? 's' : '');
const pays = PAYS.map((p) => ({ ...p, slug: net(p.nom), n: compte((o) => o.p.includes(p.iso)) })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));

const employeurs = [...Map.groupBy(offres, (o) => o.o)].filter(([, l]) => l.length >= 3).map(([nom, l]) => ({ nom, l, slug: net(nom), f: l[0].f })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
function page({ titre, desc, partage = titre, resume = desc, chemin, corps, racine, actif = '', tete = '', apercu = 'site' }) {
  const app = `${racine}index.html`, nav = [['offres', 'Offres', 'poste'], ['suivi', 'Suivi<span data-nb-suivi></span>', 'suivre'], ['profil', 'Profil', 'profil']].map(([k, v, i]) => `<a href="${actif === 'app' ? '' : racine || './'}#${k}" data-nav="${k}">${ic(i)}<span>${v}</span></a>`).join('');
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><title>${esc(titre)}</title>${site.google && !APERCU ? `<meta name="google-site-verification" content="${esc(site.google)}">` : ''}${APERCU ? '<meta name="claude:search" content="Site d\'offres d\'emploi en Afrique : ONU, ONG, institutions régionales et internationales. On cherche par métier et pays, on crée son profil pour voir un score, on suit ses candidatures.">' : ''}
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${esc(desc)}"><meta name="theme-color" content="#0071a4">
${APERCU ? '' : `<link rel="canonical" href="${URL_SITE}${chemin}"><meta property="og:title" content="${esc(partage)}"><meta property="og:description" content="${esc(resume)}"><meta property="og:type" content="website"><meta property="og:url" content="${URL_SITE}${chemin}"><meta property="og:locale" content="fr_FR"><meta property="og:site_name" content="${esc(site.nom)}"><meta property="og:image" content="${URL_SITE}/apercu/${apercu}.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(partage)}"><meta name="twitter:card" content="summary_large_image"><link rel="alternate" type="application/rss+xml" title="Nouvelles offres" href="${racine}flux.xml">
`}<link rel="icon" href="${racine}icone.svg" type="image/svg+xml"><link rel="preload" href="${racine}polices/bricolage.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="${racine}style.css">${tete}</head>
<body${APERCU ? ' class="apercu-seul"' : ''} data-racine="${racine}">
<header class="barre"><div><a class="logo" href="${actif === 'app' ? '#accueil' : app}"><img src="${racine}icone.svg" width="26" height="26" alt="">${esc(site.nom)}</a><nav class="haut-nav" aria-label="Navigation principale">${nav}</nav></div></header>
<main>${corps}</main>
<footer><div><p>Vérifiez toujours l'annonce officielle avant de postuler. ${esc(site.nom)} ne demande jamais d'argent aux candidats.</p>${APERCU ? '' : `<nav aria-label="Pied de page"><a href="${racine}nouveautes/">Nouvelles offres</a><a href="${racine}alertes/">Alertes</a><a href="${racine}pays/">Par pays</a><a href="${racine}employeurs/">Par employeur</a><a href="${racine}metiers/">Par métier</a><a href="${racine}a-propos/">À propos et sources</a><a href="${racine}licences.txt">Licences</a></nav>`}</div></footer>
<nav class="bas-nav" aria-label="Navigation principale">${nav}</nav>
<script type="module" src="${racine}app.js"></script></body></html>
`;
}
const ecrire = async (chemin, html) => { const u = ici(`public${chemin.endsWith('/') ? `${chemin}index.html` : chemin}`); await mkdir(new URL('.', u), { recursive: true }); await writeFile(u, html); };
const options = (vide) => `<option value="">${vide}</option>${Object.entries(REGIONS).map(([k, n]) => `<optgroup label="${esc(n)}"><option value="${k}">Toute l'${esc(n)}</option>${pays.filter((p) => p.region === k && p.n).map((p) => `<option value="${p.iso}">${esc(p.nom)} (${p.n})</option>`).join('')}</optgroup>`).join('')}`;
const nations = `<option value="">Choisir</option>${pays.map((p) => `<option value="${p.iso}">${esc(p.nom)}</option>`).join('')}<option value="XX">Hors d'Afrique</option>`;
const demain = new Date(+maintenant + 864e5).toISOString().slice(0, 10); // au moins deux jours pour avoir le temps de postuler
const prochaines = offres.filter((o) => o.fin && o.fin > demain && o.v).filter((o, i, a) => a.findIndex((x) => x.v === o.v && x.o === o.o) === i).slice(0, 6);
const puce = (k, t) => `<button class="puce" data-filtre="${k}" aria-pressed="false">${esc(t)}</button>`;
const desc = `${NB} offres d'emploi ouvertes en Afrique : ONU, ONG, institutions régionales et organisations internationales. Date limite, conditions et lien officiel pour chaque offre.`;

await ecrire('/', page({ titre: APERCU ? 'MyJobAfrica' : `${site.nom} : emplois ONU, ONG et institutions en Afrique`, desc, chemin: '/', racine: '', actif: 'app', corps: `
<div data-vue="accueil"><section class="hero"><div>
<h1>ONU, ONG, institutions africaines : leurs offres d'emploi au même endroit</h1>
<form id="recherche" class="cherche" role="search"><input id="q0" aria-label="Métier, organisation ou ville" placeholder="Métier, organisation, ville" autocomplete="off"><select id="pays0" aria-label="Pays">${options("Toute l'Afrique")}</select><button>${ic('cherche')}Chercher</button></form>
</div></section>
<div class="familles">${Object.entries(FAMILLES).map(([k, n]) => `<a href="#offres" data-famille="${k}"><span class="vi ${k}">${ic(k)}</span><span><b data-famille-nb="${k}">${compte((o) => o.f === k)}</b>${esc(n)}</span></a>`).join('')}</div>
<div id="rappel" class="cadre" hidden></div>
<section class="cadre"><div><div class="departs-tete"><h2>Prochaines clôtures</h2><a href="#offres">Voir les ${NB} offres</a></div><div id="departs">${tableau(prochaines)}</div></div></section>
<section class="cadre duo"><div id="pourvous" class="pan"><a class="btn" href="#profil">Créer mon profil</a><h2>Répondez-vous au profil du poste ?</h2><p>Indiquez votre métier, votre expérience, votre nationalité et vos langues. Chaque offre reçoit alors un score expliqué, et les postes fermés à votre nationalité sont signalés.</p></div>
${APERCU ? '' : `<div class="pan"><a class="btn clair" href="alertes/">Choisir mes alertes</a><h2>Ne ratez pas la prochaine offre</h2><p>Beaucoup d'offres ferment en quelques jours. Suivez les nouveautés de votre pays ou de votre métier, sans créer de compte.</p></div>`}</section>
${APERCU ? '' : `<section class="cadre"><div class="departs-tete"><h2>Principaux pays</h2><a href="pays/">Tous les pays</a></div><ul class="pays-liste">${[...pays].sort((a, b) => b.n - a.n).slice(0, 10).map((p) => `<li><a href="pays/${p.slug}/"><img src="drapeaux/${p.iso.toLowerCase()}.svg" width="28" height="21" alt="" loading="lazy"><span>${esc(p.nom)}</span><small>${p.n}</small></a></li>`).join('')}</ul></section>
<section class="cadre"><div class="departs-tete"><h2>Principaux employeurs</h2><a href="employeurs/">Tous les employeurs</a></div><ul class="pays-liste">${employeurs.slice().sort((a, b) => b.l.length - a.l.length).slice(0, 10).map((e) => `<li><a href="employeur/${e.slug}/">${vignette(e.l[0])}<span>${esc(e.nom)}</span><small>${e.l.length}</small></a></li>`).join('')}</ul></section>`}</div>
<div data-vue="offres" class="cadre" hidden><div id="outils"><h1 id="compte" aria-live="polite">${NB} offres ouvertes</h1>
<div class="cherche-ligne"><input id="q" aria-label="Rechercher" placeholder="Métier, organisation, ville" autocomplete="off"><button id="ouvrir-filtres" class="btn clair" aria-expanded="false" aria-controls="filtres">${ic('filtre')}<span>Filtres</span></button></div>
<div id="filtres"><div class="champs"><select id="pays" aria-label="Pays">${options("Toute l'Afrique")}</select><select id="metier" aria-label="Métier"><option value="">Tous les métiers</option>${METIERS.map((m, i) => [m, i, compte((o) => o.m.includes(i))]).filter((x) => x[2]).map(([m, i, n]) => `<option value="${i}">${esc(m)} (${n})</option>`).join('')}</select><select id="tri" aria-label="Trier"><option value="score">Selon mon profil</option><option value="recent">Plus récentes</option><option value="fin">Clôture la plus proche</option></select></div>
<div class="puces">${puce('neuves', 'Nouvelles depuis ma visite')}${puce('eligible', 'Je suis éligible')}${puce('po:nat', 'Poste national')}${puce('po:int', 'Poste international')}${puce('recent', 'Publiées cette semaine')}${puce('vite', 'Clôture sous 7 jours')}${Object.entries(FAMILLES).map(([k, n]) => puce(`fam:${k}`, n)).join('')}${puce('type:consultance', 'Consultance')}${puce('type:stage', 'Stage ou volontariat')}</div></div></div>
<div class="deux"><div id="colonne"><div id="liste" class="boite">${[...offres].sort((a, b) => (b.pub ?? '').localeCompare(a.pub ?? '')).slice(0, 20).map((o) => ligne(o)).join('')}</div><button id="plus" class="btn clair">Afficher plus d'offres</button></div><article id="detail" class="fiche" hidden></article></div></div>
<div data-vue="suivi" class="cadre" hidden><h1>Mes candidatures</h1><div id="suivis"></div><p class="note">Votre suivi reste sur cet appareil. Il n'est envoyé nulle part.</p></div>
<div data-vue="profil" class="cadre" hidden><div class="profil"><div><div><h1>Mon profil</h1><p class="note">Vos réponses restent sur cet appareil. Le classement change à chaque réponse.</p></div>
<fieldset><legend>Mes métiers</legend><div class="puces">${METIERS.slice(0, -1).map((m, i) => `<button class="puce" data-metier="${i}" aria-pressed="false">${esc(m)}</button>`).join('')}</div></fieldset>
<label><span>Expérience : <span id="x-txt" style="font-weight:400">3 ans</span></span><input id="x" type="range" min="0" max="15" value="3" aria-label="Années d'expérience"></label>
<div class="paire"><label>Nationalité<select id="nat">${nations}</select></label><label>Pays de résidence<select id="res">${nations}</select></label></div>
<fieldset><legend>Langues de travail</legend><div class="puces">${Object.entries(LANGUE).map(([k, n]) => `<button class="puce" data-langue="${k}" aria-pressed="false">${n[0].toUpperCase()}${n.slice(1)}</button>`).join('')}</div></fieldset></div>
<aside id="resultat" aria-live="polite"></aside></div></div>` }));
await writeFile(ici('public/offres.json'), `[\n${offres.map((o) => JSON.stringify(o)).join(',\n')}\n]\n`);
await writeFile(ici('public/icone.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#0071a4"/><path d="M7 23V9h3.6L16 17l5.4-8H25v14h-3.7v-8L16 22.600l-5.300-7.600v8z" fill="#fff"/></svg>');

if (!APERCU) {
  // Images d'aperçu des liens partagés : une par offre et par page de liste, une pour le reste du site.
  const dessins = [];
  const dessiner = (nom, faits) => { dessins.push([nom, faits]); return nom; };
  dessiner('site', { titre: "Les offres d'emploi de l'ONU, des ONG et des institutions en Afrique", lieu: 'Gratuit, sans compte' });
  const chemins = ['/'], maj = new Map(), auj = maintenant.toISOString().slice(0, 10);
  const js = (x) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`;
  const fil = (...e) => js({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [[site.nom, '/'], ...e].map(([name, c], i) => ({ '@type': 'ListItem', position: i + 1, name, item: URL_SITE + c })) });
  // Employeurs avec au moins trois offres : une page par nom, sans « Bureau du… ».
  const metiers = METIERS.slice(0, -1).map((nom, i) => ({ nom, i, slug: net(nom), l: offres.filter((o) => o.m.includes(i)) })).filter((m) => m.l.length);
  const voir = (o, r) => { const e = employeurs.find((x) => x.nom === o.o), m = metiers.find((x) => x.i === o.m[0]); return `<nav class="voir" aria-label="Offres proches"><span>Voir aussi :</span>${e ? `<a href="${r}employeur/${e.slug}/">${esc(e.nom)}</a>` : ''}${o.p.slice(0, 3).filter((p) => pays.find((x) => x.iso === p).n).map((p) => `<a href="${r}pays/${pays.find((x) => x.iso === p).slug}/">${esc(nomPays([p]))}</a>`).join('')}${m ? `<a href="${r}metier/${m.slug}/">${esc(m.nom)}</a>` : ''}</nav>`; };
  for (const o of offres) {
    const { slug, ...donnees } = o, chemin = `/offre/${slug}/`;
    chemins.push(chemin); if (o.aj) maj.set(chemin, o.aj);
    await ecrire(chemin, page({ titre: `${o.t}, ${o.o}, ${lieu(o)} | ${site.nom}`, desc: `${TYPES[o.type]} chez ${o.o} (${lieu(o)}).${o.fin ? ` Date limite : ${dateFr(o.fin)}.` : ''} Conditions, langues demandées et lien vers l'annonce.`, partage: o.t, apercu: dessiner(slug, { titre: o.t, sous: PORTEE[o.po] ? `${o.o}  ·  ${PORTEE[o.po][1]}` : o.o, pays: o.p, lieu: lieu(o), date: o.fin ? `Jusqu'au ${dateFr(o.fin)}` : '' }), resume: 'Conditions, langues demandées et lien officiel pour postuler.', chemin, racine: '../../', corps: `<div class="cadre etroit"><a class="lien retour" href="../../index.html#offres">${ic('gauche')}Toutes les offres</a><p id="fermee" class="alerte" hidden>La date limite de cette offre est passée.</p><article class="fiche">${fiche(o, { racine: '../../index.html', niveau: 1, site: `${URL_SITE}/` })}</article>${voir(o, '../../')}</div><script type="application/json" id="offre-json">${JSON.stringify(donnees).replace(/</g, '\\u003c')}</script>`, tete: fil([nomPays(o.p.slice(0, 1)), `/pays/${pays.find((x) => x.iso === o.p[0]).slug}/`], [o.t, chemin]) }));
  }
  const listes = pays.filter((p) => p.n);
  const flux = async (chemin, titre, l) => ecrire(chemin, `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${esc(titre)}</title><link>${URL_SITE}/</link><description>${esc(site.description)}</description><language>fr</language>${l.filter((o) => o.pub ?? o.aj).sort((a, b) => (b.aj ?? b.pub).localeCompare(a.aj ?? a.pub) || (b.pub ?? '').localeCompare(a.pub ?? '')).slice(0, 60).map((o) => `<item><title>${esc(`${o.t}, ${o.o}, ${lieu(o)}`)}</title><link>${URL_SITE}/offre/${o.slug}/</link><guid isPermaLink="false">${esc(o.id)}</guid><pubDate>${new Date(o.aj ?? o.pub).toUTCString()}</pubDate><description>${esc(o.fin ? `Date limite : ${dateFr(o.fin)}.` : 'Date limite non affichée.')} ${esc(o.d)}</description></item>`).join('')}</channel></rss>\n`);
  // Une page de liste, avec son flux d'alertes.
  const pageListe = async ({ chemin, l, titre, h1, desc: resume, note = '', fluxDe, parent, filtre = '', dessin }) => {
    chemins.push(chemin); maj.set(chemin, auj);
    await ecrire(chemin, page({ titre: `${titre} | ${site.nom}`, desc: resume, chemin, racine: '../../', apercu: dessiner(fluxDe, dessin), tete: `${fil(parent, [h1.nom, chemin])}<link rel="alternate" type="application/rss+xml" title="${esc(h1.nom)}" href="../../flux/${fluxDe}.xml">`, corps: `<div class="cadre etroit"><h1 class="avec-dr">${h1.image}${esc(h1.nom)} : ${l.length} offre${s(l.length)} ouverte${s(l.length)}</h1>${note ? `<p class="note">${esc(note)}</p>` : ''}<div class="boite">${l.map((o) => ligne(o, { href: `../../offre/${o.slug}/`, racine: '../../' })).join('')}</div><div class="actions"><a class="btn clair" href="../../index.html${filtre}#offres">Trier selon mon profil</a><a class="btn clair" href="../../alertes/?flux=${fluxDe}">${ic('horloge')}Recevoir les nouvelles</a></div></div>` }));
    await flux(`/flux/${fluxDe}.xml`, `${site.nom} : ${h1.nom}`, l);
  };
  const noms = (l, n = 5) => liste([...new Set(l.map((o) => o.o))].slice(0, n)), ou = (l) => { const c = Object.entries(l.flatMap((o) => o.p).reduce((a, p) => ({ ...a, [p]: (a[p] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([p]) => nomPays([p])); return liste(c); };
  for (const p of listes) {
    const l = offres.filter((o) => o.p.includes(p.iso));
    await pageListe({ chemin: `/pays/${p.slug}/`, l, titre: `Emploi ONU et ONG, ${p.nom} : ${p.n} offre${s(p.n)} ouverte${s(p.n)}`, h1: { nom: p.nom, image: `<img src="../../drapeaux/${p.iso.toLowerCase()}.svg" width="32" height="24" alt="">` }, desc: `${p.n} offre${s(p.n)} d'emploi de l'ONU, d'ONG et d'institutions internationales : ${p.nom}. Employeurs : ${noms(l)}.`, fluxDe: `pays-${p.slug}`, parent: ['Pays', '/pays/'], filtre: `?pays=${p.iso}`, dessin: { titre: `Emplois ONU et ONG : ${p.nom}`, pays: [p.iso], lieu: p.nom, date: 'Mis à jour chaque jour' } });
  }
  for (const e of employeurs) await pageListe({ chemin: `/employeur/${e.slug}/`, l: e.l, titre: `${e.nom} recrute en Afrique : ${e.l.length} offres ouvertes`, h1: { nom: e.nom, image: `<span class="vi ${e.f}">${ic(e.f)}</span>` }, desc: `${e.l.length} offres d'emploi ouvertes chez ${e.nom} en Afrique : ${ou(e.l)}. Date limite, conditions et lien officiel.`, note: `${site.nom} est un site indépendant. La candidature se fait toujours sur le site officiel de l'employeur.`, fluxDe: `employeur-${e.slug}`, parent: ['Employeurs', '/employeurs/'], filtre: `?q=${encodeURIComponent(e.nom)}`, dessin: { titre: `${e.nom} : offres d'emploi en Afrique`, lieu: 'Site indépendant', date: 'Mis à jour chaque jour' } });
  for (const m of metiers) await pageListe({ chemin: `/metier/${m.slug}/`, l: m.l, titre: `${m.nom} : emplois ONU et ONG en Afrique`, h1: { nom: m.nom, image: ic('poste') }, desc: `${m.l.length} offre${s(m.l.length)} ouverte${s(m.l.length)} en Afrique, métier « ${m.nom} » : ${ou(m.l)}. Employeurs : ${noms(m.l)}.`, fluxDe: `metier-${m.slug}`, parent: ['Métiers', '/metiers/'], filtre: `?metier=${m.i}`, dessin: { titre: `${m.nom} : emplois en Afrique`, lieu: 'ONU, ONG et institutions', date: 'Mis à jour chaque jour' } });
  const index = (chemin, h1, l, dossier) => ecrire(chemin, page({ titre: `${h1} | ${site.nom}`, desc, chemin, racine: '../', corps: `<div class="cadre"><h1>${h1}</h1><ul class="pays-liste">${l.map((x) => `<li><a href="../${dossier}/${x.slug}/"><span>${esc(x.nom)}</span><small>${x.l.length}</small></a></li>`).join('')}</ul></div>` }));
  await index('/employeurs/', 'Offres par employeur', employeurs, 'employeur'); await index('/metiers/', 'Offres par métier', metiers, 'metier');
  chemins.push('/employeurs/', '/metiers/', '/nouveautes/', '/alertes/'); maj.set('/nouveautes/', auj);

  // Nouvelles offres, jour par jour, avec un message prêt à partager.
  const { bilan } = await import('./lib/alerte.mjs');
  const ajouts = [...Map.groupBy(offres.filter((o) => o.aj), (o) => o.aj)].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 4), dernier = ajouts[0], texte = dernier ? bilan(dernier[1], dernier[0], URL_SITE) : '';
  const chaines = [['whatsapp', 'WhatsApp'], ['telegram', 'Telegram']].filter(([k]) => /^https:\/\//.test(site[k] ?? '')).map(([k, n]) => `<a class="btn" href="${esc(site[k])}" target="_blank" rel="noopener">${ic(k === 'whatsapp' ? 'whatsapp' : 'sortie')}Suivre la chaîne ${n}</a>`).join('');
  await ecrire('/nouveautes/', page({ titre: `Nouvelles offres d'emploi en Afrique | ${site.nom}`, desc: `Les dernières offres de l'ONU, des ONG et des institutions ajoutées sur ${site.nom}, jour par jour.`, chemin: '/nouveautes/', racine: '../', corps: `<div class="cadre etroit"><h1>Nouvelles offres</h1>${texte ? `<div class="actions"><a class="btn clair" href="https://wa.me/?text=${encodeURIComponent(texte)}" target="_blank" rel="noopener">${ic('whatsapp')}Partager les nouveautés</a><button class="btn clair" data-copier="bilan">Copier le message</button><a class="btn clair" href="../alertes/">${ic('horloge')}Mes alertes</a></div><textarea id="bilan" hidden readonly>${esc(texte)}</textarea>` : ''}${chaines}${ajouts.map(([j, l]) => `<h2>Ajoutées le ${dateFr(j)} (${l.length})</h2><div class="boite">${l.slice(0, 80).map((o) => ligne(o, { href: `../offre/${o.slug}/`, racine: '../' })).join('')}</div>${l.length > 80 ? `<p class="note">${l.length - 80} autres offres dans la liste complète.</p>` : ''}`).join('') || '<p>Aucune nouvelle offre ces derniers jours.</p>'}</div>` }));
  const choix = (groupe, l, prefixe) => `<optgroup label="${groupe}">${l.map((x) => `<option value="${prefixe}-${x.slug}">${esc(x.nom)}</option>`).join('')}</optgroup>`;
  await ecrire('/alertes/', page({ titre: `Alertes emploi en Afrique, sans compte | ${site.nom}`, desc: 'Suivez les nouvelles offres de votre pays, de votre métier ou de votre employeur, sans créer de compte ni donner votre adresse.', chemin: '/alertes/', racine: '../', corps: `<div class="cadre texte"><h1>Mes alertes</h1>
${chaines ? `<h2>Chaque jour sur votre téléphone</h2><p>Les nouvelles offres du jour, dans une chaîne que vous quittez quand vous voulez.</p><div class="actions">${chaines}</div>` : ''}
<h2>À chaque visite</h2><p>Le site retient, sur votre appareil seulement, les offres déjà vues. À votre retour, l'accueil indique ce qui est nouveau et ce qui ferme bientôt parmi les offres que vous suivez.</p><p><a class="btn clair" href="../index.html#profil">Régler mon profil</a></p>
<h2>Par flux</h2><p>Choisissez un sujet, puis collez l'adresse dans une application de lecture de flux (Feedly, Inoreader) ou un service qui envoie un flux par e-mail.</p>
<div class="champs"><select id="flux" aria-label="Sujet de l'alerte"><option value="">Toutes les offres</option>${choix('Pays', listes, 'pays')}${choix('Métiers', metiers, 'metier')}${choix('Employeurs', employeurs, 'employeur')}</select></div>
<p class="adresse"><a id="flux-lien" href="../flux.xml">${esc(URL_SITE)}/flux.xml</a></p><p><button class="btn clair" data-copier="flux-lien">Copier l'adresse</button></p></div>` }));

  // Offres closes : la page reste pour les liens déjà partagés, sans être proposée aux moteurs de recherche.
  const vivants = new Set(offres.map((o) => o.slug)), brutes = [...(await json('data/offres.json', [])), ...(await json('data/selection.json', []))];
  const closes = archiver(await json('data/closes.json', []), brutes, new Set(brutes.map((o) => o.id)), auj).map((o) => ({ ...o, t: titreCourt(o) })).map((o) => ({ ...o, slug: slug(o) })).filter((o) => !vivants.has(o.slug) && vivants.add(o.slug));
  for (const o of closes) {
    const region = (x) => x.p.some((p) => o.p.some((q) => pays.find((y) => y.iso === p).region === pays.find((y) => y.iso === q).region)), note = (x) => (x.p.some((p) => o.p.includes(p)) ? 4 : region(x) ? 2 : 0) + (x.m.includes(o.m[0]) ? 3 : 0) + (x.o === o.o ? 1 : 0);
    const proches = offres.map((x) => [note(x), x]).filter(([n]) => n >= 3).sort((a, b) => b[0] - a[0]).slice(0, 6).map((x) => x[1]);
    await ecrire(`/offre/${o.slug}/`, page({ titre: `${o.t}, ${o.o} (offre close) | ${site.nom}`, desc: `Offre close : ${o.t}, ${o.o}. Voir les offres proches encore ouvertes.`, chemin: `/offre/${o.slug}/`, racine: '../../', tete: '<meta name="robots" content="noindex">', corps: `<div class="cadre etroit" data-close><p class="alerte">Cette offre n'est plus ouverte.</p><h1>${esc(o.t)}</h1><p class="note">${esc(o.o)}, ${esc(lieu(o))}${o.fin ? `. Date limite : ${dateFr(o.fin)}` : ''}</p>${proches.length ? `<h2>Offres proches encore ouvertes</h2><div class="boite">${proches.map((x) => ligne(x, { href: `../${x.slug}/`, racine: '../../' })).join('')}</div>` : ''}${voir(o, '../../')}<div class="actions"><a class="btn" href="../../index.html#offres">Voir toutes les offres</a></div></div>` }));
  }
  chemins.push('/pays/', '/a-propos/');
  await ecrire('/pays/', page({ titre: `Offres d'emploi par pays d'Afrique | ${site.nom}`, desc, chemin: '/pays/', racine: '../', corps: `<div class="cadre"><h1>Offres par pays</h1>${Object.entries(REGIONS).map(([k, r]) => [r, listes.filter((p) => p.region === k)]).filter(([, l]) => l.length).map(([r, l]) => `<h2>${esc(r)}</h2><ul class="pays-liste">${l.map((p) => `<li><a href="${p.slug}/"><img src="../drapeaux/${p.iso.toLowerCase()}.svg" width="28" height="21" alt="" loading="lazy"><span>${esc(p.nom)}</span><small>${p.n}</small></a></li>`).join('')}</ul>`).join('')}</div>` }));
  const manuelles = [...new Set(offres.filter((o) => o.id.startsWith('sel-')).map((o) => o.o))].sort((a, b) => a.localeCompare(b, 'fr'));
  await ecrire('/a-propos/', page({ titre: `À propos et sources | ${site.nom}`, desc: site.description, chemin: '/a-propos/', racine: '../', corps: `<div class="cadre texte"><h1>À propos</h1><p>${esc(site.description)}</p>
<h2>D'où viennent les offres</h2><p>Une lecture automatique parcourt chaque jour les portails de recrutement suivants :</p><ul>${sources.filter((x) => etat[x.id]?.le).map((x) => `<li>${esc(x.nom)}, lu le ${dateFr(etat[x.id].le)}</li>`).join('')}</ul>${manuelles.length ? `<p>D'autres offres sont relevées avec un moteur de recherche, car le site de l'employeur limite la lecture automatique : ${esc(liste(manuelles))}.</p>` : ''}
<h2>Ce que le site affiche</h2><p>Des faits (poste, lieu, date limite, conditions) et un court extrait. L'annonce complète reste sur le site de l'employeur, où se fait la candidature. Ces faits sont lus par un programme : en cas de différence, l'annonce officielle fait foi.</p>
<h2>Poste national ou international</h2><ul>${Object.values(PORTEE).map(([, n, x]) => `<li><b>${n}</b> : ${x}</li>`).join('')}</ul><p>La mention vient du grade ou du texte de l'annonce. Si rien ne l'indique, le site affiche « non précisé ».</p>
<h2>Comment le score est calculé</h2><p>Sur 100 points : métier 40, expérience 20, lieu 15, éligibilité 15, langue 10. Il aide à trier les offres et ne prédit pas la réponse de l'employeur.</p>
<h2>Vos données</h2><p>Votre profil et votre suivi restent dans votre navigateur. Le site n'a ni compte, ni publicité, ni outil de mesure d'audience.</p>
<h2>Arnaques</h2><p>Aucun employeur sérieux ne demande d'argent pour une candidature, un test ou un visa. Postulez uniquement sur le site officiel de l'organisation.</p>${site.contact ? `<h2>Contact et retrait d'une annonce</h2><p>${esc(site.contact)}</p>` : ''}</div>` }));
  await writeFile(ici('public/404.html'), page({ titre: `Page introuvable | ${site.nom}`, desc, chemin: '/404.html', racine: `${BASE}/`, corps: `<div class="cadre"><h1>Cette page n'existe plus</h1><p>L'offre est sans doute clôturée.</p><p><a class="btn" href="${BASE}/index.html#offres">Voir les offres ouvertes</a></p></div>`, tete: '<meta name="robots" content="noindex">' }));
  await writeFile(ici('public/sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${chemins.map((c) => `<url><loc>${URL_SITE}${c}</loc>${maj.has(c) ? `<lastmod>${maj.get(c)}</lastmod>` : ''}</url>`).join('')}</urlset>\n`);
  await writeFile(ici('public/robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${URL_SITE}/sitemap.xml\n`);
  await flux('/flux.xml', site.nom, offres);
  await mkdir(ici('public/apercu/'), { recursive: true });
  for (let i = 0; i < dessins.length; i += 8) await Promise.all(dessins.slice(i, i + 8).map(async ([nom, faits]) => writeFile(ici(`public/apercu/${nom}.png`), await image(faits))));
  await writeFile(ici('public/.nojekyll'), '');
  if (new Set(chemins).size !== chemins.length) throw new Error('Deux offres ont la même adresse');
  console.log(`${NB} offres, ${listes.length} pays, ${chemins.length} pages, ${closes.length} offres closes gardées`);
} else console.log(`Aperçu : ${NB} offres`);
