// Construit le site statique dans public/. Usage : node build.mjs   (BASE=/depot pour une adresse du type exemple.github.io/depot)
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { PAYS, REGIONS, simple } from './lib/pays.mjs';
import { titreCourt } from './lib/lecture.mjs';

const ici = (p) => new URL(p, import.meta.url), json = async (p, d) => { try { return JSON.parse(await readFile(ici(p), 'utf8')); } catch (e) { if (e.code === 'ENOENT' && d !== undefined) return d; throw e; } };
const APERCU = process.argv.includes('--apercu');
await rm(ici('public/'), { recursive: true, force: true });
await cp(ici('site/'), ici('public/'), { recursive: true });
await cp(ici('lib/pays.mjs'), ici('public/pays.js')); await cp(ici('lib/metiers.mjs'), ici('public/metiers.js'));
const { FAMILLES, LANGUE, METIERS, TYPES, dateFr, esc, fiche, ic, ligne, liste, nomPays, lieu, ouverte, tableau } = await import('./public/commun.js');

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
  for (const o of toutes) if (!main(o) && !o.r) { auto.set(titre(o), o); auto.set(poste(o), o); }
  // Offre venue d'un site relais : elle s'efface devant celle de l'employeur, après lui avoir donné sa date limite.
  for (const o of toutes) if (!main(o) && o.r) { const a = auto.get(titre(o)); if (a && !a.r) { doublons.add(o); a.fin ??= o.fin; } else if (!a) auto.set(titre(o), o); }
  for (const o of toutes) if (main(o)) { const a = auto.get(poste(o)) ?? auto.get(titre(o)); if (!a) continue; if (a.r) { doublons.add(a); o.fin ??= a.fin; if (o.r || !/\d{4}/.test(poste(o))) { o.u = a.u; o.r = a.r; } } else if (!a.d) { doublons.add(a); o.u = a.u; } else { doublons.add(o); a.fin ??= o.fin; a.c ||= o.c; } }
  return toutes.filter((o) => {
    if (doublons.has(o) || !ouverte(o, d) || (!o.fin && ((main(o) ? o.vu : o.pub ?? o.vu) ?? '9') < limite(o))) return false;
    const cle = [simple(o.t).replace(/[^a-z0-9]/g, ''), simple(o.o), [...o.p].sort(), simple(o.v), o.fin].join('|');
    return !vus.has(cle) && vus.add(cle);
  });
}
const net = (t, n = 70) => simple(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, n).replace(/-$/, '');
const offres = publiables([...(await json('data/offres.json', [])), ...(await json('data/selection.json', []))].map((o) => ({ ...o, t: titreCourt(o) })), maintenant)
  .map(({ s, ref, vu, lu, ...o }) => ({ r: '', c: '', dl: 'fr', ...o, slug: `${net(o.t)}-${net(o.v || nomPays(o.p), 24)}-${net(o.id, 90).split('-').at(-1).slice(-10)}` }));
if (!offres.length) throw new Error('Aucune offre à publier : construction arrêtée pour ne pas mettre en ligne un site vide.');
const fin = (o) => o.fin ?? '9999';
offres.sort((a, b) => fin(a).localeCompare(fin(b)) || a.id.localeCompare(b.id));
const compte = (f) => offres.filter(f).length, NB = offres.length, s = (n) => (n > 1 ? 's' : '');
const pays = PAYS.map((p) => ({ ...p, slug: net(p.nom), n: compte((o) => o.p.includes(p.iso)) })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));

function page({ titre, desc, partage = titre, resume = desc, chemin, corps, racine, actif = '', tete = '' }) {
  const app = `${racine}index.html`, nav = [['offres', 'Offres', 'poste'], ['suivi', 'Suivi<span data-nb-suivi></span>', 'suivre'], ['profil', 'Profil', 'profil']].map(([k, v, i]) => `<a href="${actif === 'app' ? '' : racine || './'}#${k}" data-nav="${k}">${ic(i)}<span>${v}</span></a>`).join('');
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><title>${esc(titre)}</title>${APERCU ? '<meta name="claude:search" content="Site d\'offres d\'emploi en Afrique : ONU, ONG, institutions régionales et internationales. On cherche par métier et pays, on crée son profil pour voir un score, on suit ses candidatures.">' : ''}
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${esc(desc)}"><meta name="theme-color" content="#0071a4">
${APERCU ? '' : `<link rel="canonical" href="${URL_SITE}${chemin}"><meta property="og:title" content="${esc(partage)}"><meta property="og:description" content="${esc(resume)}"><meta property="og:type" content="website"><meta property="og:url" content="${URL_SITE}${chemin}"><meta property="og:locale" content="fr_FR"><meta property="og:site_name" content="${esc(site.nom)}"><link rel="alternate" type="application/rss+xml" title="Nouvelles offres" href="${racine}flux.xml">
`}<link rel="icon" href="${racine}icone.svg" type="image/svg+xml"><link rel="preload" href="${racine}polices/bricolage.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="${racine}style.css">${tete}</head>
<body${APERCU ? ' class="apercu-seul"' : ''} data-racine="${racine}">
<header class="barre"><div><a class="logo" href="${actif === 'app' ? '#accueil' : app}"><img src="${racine}icone.svg" width="26" height="26" alt="">${esc(site.nom)}</a><nav class="haut-nav" aria-label="Navigation principale">${nav}</nav></div></header>
<main>${corps}</main>
<footer><div><p>Vérifiez toujours l'annonce officielle avant de postuler. ${esc(site.nom)} ne demande jamais d'argent aux candidats.</p>${APERCU ? '' : `<nav aria-label="Pied de page"><a href="${racine}pays/">Offres par pays</a><a href="${racine}a-propos/">À propos et sources</a><a href="${racine}flux.xml">Flux RSS</a><a href="${racine}licences.txt">Licences</a></nav>`}</div></footer>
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
<section class="cadre"><div><div class="departs-tete"><h2>Prochaines clôtures</h2><a href="#offres">Voir les ${NB} offres</a></div><div id="departs">${tableau(prochaines)}</div></div></section>
<section class="cadre" id="pourvous"><a class="btn" href="#profil">Créer mon profil</a><div class="entete"><div><h2>Répondez-vous au profil du poste ?</h2><p>Indiquez votre métier, votre expérience, votre nationalité et vos langues. Chaque offre reçoit alors un score expliqué, et les postes fermés à votre nationalité sont signalés.</p></div></div></section></div>
<div data-vue="offres" class="cadre" hidden><div id="outils"><h1 id="compte" aria-live="polite">${NB} offres ouvertes</h1>
<div class="champs"><input id="q" aria-label="Rechercher" placeholder="Métier, organisation, ville" autocomplete="off"><select id="pays" aria-label="Pays">${options("Toute l'Afrique")}</select><select id="metier" aria-label="Métier"><option value="">Tous les métiers</option>${METIERS.map((m, i) => [m, i, compte((o) => o.m.includes(i))]).filter((x) => x[2]).map(([m, i, n]) => `<option value="${i}">${esc(m)} (${n})</option>`).join('')}</select><select id="tri" aria-label="Trier"><option value="score">Selon mon profil</option><option value="recent">Plus récentes</option><option value="fin">Clôture la plus proche</option></select></div>
<div class="puces">${puce('eligible', 'Je suis éligible')}${puce('recent', 'Publiées cette semaine')}${puce('vite', 'Clôture sous 7 jours')}${Object.entries(FAMILLES).map(([k, n]) => puce(`fam:${k}`, n)).join('')}${puce('type:consultance', 'Consultance')}${puce('type:stage', 'Stage ou volontariat')}</div></div>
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
  const chemins = ['/'];
  for (const o of offres) {
    const { slug, ...donnees } = o, chemin = `/offre/${slug}/`;
    chemins.push(chemin);
    await ecrire(chemin, page({ titre: `${o.t}, ${o.o}, ${lieu(o)} | ${site.nom}`, desc: `${TYPES[o.type]} chez ${o.o} (${lieu(o)}).${o.fin ? ` Date limite : ${dateFr(o.fin)}.` : ''} Conditions, langues demandées et lien vers l'annonce.`, partage: o.t, resume: 'Conditions, langues demandées et lien officiel pour postuler.', chemin, racine: '../../', corps: `<div class="cadre etroit"><a class="lien retour" href="../../index.html#offres">${ic('gauche')}Toutes les offres</a><p id="fermee" class="alerte" hidden>La date limite de cette offre est passée.</p><article class="fiche">${fiche(o, { racine: '../../index.html', niveau: 1, site: `${URL_SITE}/` })}</article></div><script type="application/json" id="offre-json">${JSON.stringify(donnees).replace(/</g, '\\u003c')}</script>` }));
  }
  const listes = pays.filter((p) => p.n);
  for (const p of listes) {
    const chemin = `/pays/${p.slug}/`, l = offres.filter((o) => o.p.includes(p.iso)); chemins.push(chemin);
    await ecrire(chemin, page({ titre: `Emploi ONU et ONG, ${p.nom} : ${p.n} offre${s(p.n)} ouverte${s(p.n)} | ${site.nom}`, desc: `${p.n} offre${s(p.n)} d'emploi de l'ONU, d'ONG et d'institutions internationales : ${p.nom}. Employeurs : ${liste([...new Set(l.map((o) => o.o))].slice(0, 5))}.`, chemin, racine: '../../', corps: `<div class="cadre etroit"><h1 class="avec-dr"><img src="../../drapeaux/${p.iso.toLowerCase()}.svg" width="32" height="24" alt="">${esc(p.nom)} : ${p.n} offre${s(p.n)} ouverte${s(p.n)}</h1><div class="boite">${l.map((o) => ligne(o, { href: `../../offre/${o.slug}/`, racine: '../../' })).join('')}</div><p><a class="btn clair" href="../../index.html?pays=${p.iso}#offres">Filtrer ces offres</a></p></div>` }));
  }
  chemins.push('/pays/', '/a-propos/');
  await ecrire('/pays/', page({ titre: `Offres d'emploi par pays d'Afrique | ${site.nom}`, desc, chemin: '/pays/', racine: '../', corps: `<div class="cadre"><h1>Offres par pays</h1>${Object.entries(REGIONS).map(([k, r]) => [r, listes.filter((p) => p.region === k)]).filter(([, l]) => l.length).map(([r, l]) => `<h2>${esc(r)}</h2><ul class="pays-liste">${l.map((p) => `<li><a href="${p.slug}/"><img src="../drapeaux/${p.iso.toLowerCase()}.svg" width="28" height="21" alt="" loading="lazy"><span>${esc(p.nom)}</span><small>${p.n}</small></a></li>`).join('')}</ul>`).join('')}</div>` }));
  const manuelles = [...new Set(offres.filter((o) => o.id.startsWith('sel-')).map((o) => o.o))].sort((a, b) => a.localeCompare(b, 'fr'));
  await ecrire('/a-propos/', page({ titre: `À propos et sources | ${site.nom}`, desc: site.description, chemin: '/a-propos/', racine: '../', corps: `<div class="cadre texte"><h1>À propos</h1><p>${esc(site.description)}</p>
<h2>D'où viennent les offres</h2><p>Une lecture automatique parcourt chaque jour les portails de recrutement suivants :</p><ul>${sources.filter((x) => etat[x.id]?.le).map((x) => `<li>${esc(x.nom)}, lu le ${dateFr(etat[x.id].le)}</li>`).join('')}</ul>${manuelles.length ? `<p>D'autres offres sont relevées avec un moteur de recherche, car le site de l'employeur limite la lecture automatique : ${esc(liste(manuelles))}.</p>` : ''}
<h2>Ce que le site affiche</h2><p>Des faits (poste, lieu, date limite, conditions) et un court extrait. L'annonce complète reste sur le site de l'employeur, où se fait la candidature. Ces faits sont lus par un programme : en cas de différence, l'annonce officielle fait foi.</p>
<h2>Comment le score est calculé</h2><p>Sur 100 points : métier 40, expérience 20, lieu 15, éligibilité 15, langue 10. Il aide à trier les offres et ne prédit pas la réponse de l'employeur.</p>
<h2>Vos données</h2><p>Votre profil et votre suivi restent dans votre navigateur. Le site n'a ni compte, ni publicité, ni outil de mesure d'audience.</p>
<h2>Arnaques</h2><p>Aucun employeur sérieux ne demande d'argent pour une candidature, un test ou un visa. Postulez uniquement sur le site officiel de l'organisation.</p>${site.contact ? `<h2>Contact et retrait d'une annonce</h2><p>${esc(site.contact)}</p>` : ''}</div>` }));
  await writeFile(ici('public/404.html'), page({ titre: `Page introuvable | ${site.nom}`, desc, chemin: '/404.html', racine: `${BASE}/`, corps: `<div class="cadre"><h1>Cette page n'existe plus</h1><p>L'offre est sans doute clôturée.</p><p><a class="btn" href="${BASE}/index.html#offres">Voir les offres ouvertes</a></p></div>`, tete: '<meta name="robots" content="noindex">' }));
  await writeFile(ici('public/sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${chemins.map((c) => `<url><loc>${URL_SITE}${c}</loc></url>`).join('')}</urlset>\n`);
  await writeFile(ici('public/robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${URL_SITE}/sitemap.xml\n`);
  const recentes = offres.filter((o) => o.pub).sort((a, b) => b.pub.localeCompare(a.pub)).slice(0, 60);
  await writeFile(ici('public/flux.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${esc(site.nom)}</title><link>${URL_SITE}/</link><description>${esc(site.description)}</description><language>fr</language>${recentes.map((o) => `<item><title>${esc(`${o.t}, ${o.o}, ${lieu(o)}`)}</title><link>${URL_SITE}/offre/${o.slug}/</link><guid isPermaLink="false">${esc(o.id)}</guid><pubDate>${new Date(o.pub).toUTCString()}</pubDate><description>${esc(o.fin ? `Date limite : ${dateFr(o.fin)}.` : 'Date limite non affichée.')} ${esc(o.d)}</description></item>`).join('')}</channel></rss>\n`);
  await writeFile(ici('public/.nojekyll'), '');
  if (new Set(chemins).size !== chemins.length) throw new Error('Deux offres ont la même adresse');
  console.log(`${NB} offres, ${listes.length} pays, ${chemins.length} pages`);
} else console.log(`Aperçu : ${NB} offres`);
