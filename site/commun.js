// Code partagé par la construction du site et par le navigateur : calcul du score et rendu des fiches.
import { PAR_ISO, REGIONS, simple } from './pays.js';
import { METIERS } from './metiers.js';
import { ic } from './icones.js';

export { PAR_ISO, REGIONS, METIERS, ic, simple };
export const FAMILLES = { onu: 'Nations Unies', ong: 'ONG et but non lucratif', reg: 'Institutions régionales', int: 'Organisations internationales' };
export const TYPES = { emploi: 'Emploi', consultance: 'Consultance', stage: 'Stage ou volontariat' };
/** Nom court, nom complet, explication. */
export const PORTEE = { nat: ['National', 'Poste national', 'recrutement local, en général réservé aux ressortissants du pays ou aux résidents autorisés à y travailler.'], int: ['International', 'Poste international', 'en principe ouvert à toutes les nationalités, parfois sauf celle du pays du poste.'], reg: ['Régional', 'Poste régional', "réservé aux ressortissants de plusieurs pays, par exemple les membres de l'organisation."] };
export const LANGUE = { fr: 'français', en: 'anglais', pt: 'portugais', ar: 'arabe', es: 'espagnol', sw: 'swahili', am: 'amharique', rw: 'kinyarwanda', so: 'somali', ti: 'tigrinya', om: 'oromo', rn: 'kirundi', ha: 'haoussa', ln: 'lingala' };

export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const lien = (u) => (/^https?:\/\//i.test(u) ? esc(u) : '#');
const jour = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
export const restants = (fin, d = new Date()) => (fin ? Math.round((Date.parse(fin) - jour(d)) / 864e5) : null);
export const dateFr = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/^1 /, '1er ');
export const dans = (n) => (n === null ? 'Date limite non affichée' : n === 0 ? "Clôture aujourd'hui" : n === 1 ? 'Clôture demain' : `${n} jours restants`);
export const court = (n) => (n === null ? '…' : n === 0 ? "Aujourd'hui" : n === 1 ? 'Demain' : `${n} jours`);
export const nomPays = (p) => (p.length > 3 ? `${p.length} pays d'Afrique` : p.map((c) => PAR_ISO[c].nom).join(', '));
export const lieu = (o) => (o.v ? `${o.v}, ${nomPays(o.p)}` : nomPays(o.p));
export const liste = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} et ${a.at(-1)}` : a[0] ?? '');
export const ouverte = (o, d) => o.fin === null || restants(o.fin, d) >= 0;

const SIGLES = { 'Save the Children': 'StC', 'Médecins du Monde': 'MdM', 'One Acre Fund': 'OAF', GiveDirectly: 'GD', 'Educate!': 'EDU', 'Fondation Gates': 'GATES', 'Union africaine': 'UA', 'Plan International': 'PLAN', 'Expertise France': 'EF', LuxDev: 'LUX', Enabel: 'ENA', 'ONU Femmes': 'ONU F', 'Banque africaine de développement': 'BAD', 'OMS Afrique': 'OMS', 'Volontaires des Nations Unies': 'VNU', 'Terre des hommes': 'Tdh', 'International IDEA': 'IDEA', Saferworld: 'SW', "Commission économique pour l'Afrique": 'CEA' };
/** Vignette de l'employeur : son sigle, dans la couleur de sa famille. */
export function vignette(o) {
  const court = o.o.split(/[,(]/)[0].trim(), s = SIGLES[court] ?? (court.length <= 6 ? court : court.split(/[\s-]+/).filter((m) => m.length > 3).map((m) => m[0].toUpperCase()).join('').slice(0, 4));
  return `<span class="vi ${o.f}${s.length > 4 ? ' long' : ''}" aria-hidden="true">${esc(s)}</span>`;
}
const drapeau = (o, racine) => (o.p.length > 3 ? ic('lieu') : o.p.map((p) => `<img class="dr" src="${racine}drapeaux/${p.toLowerCase()}.svg" width="16" height="12" alt="" loading="lazy">`).join(''));
const urgence = (n) => (n === null ? ' sans' : n <= 5 ? ' vite' : '');
const cloture = (o) => { const n = restants(o.fin); return `<span class="j${urgence(n)}" title="${dans(n)}"><span class="lu">${dans(n)}</span><span aria-hidden="true">${n === null ? 'Sans date' : court(n)}</span></span>`; };
/** Score en anneau. */
export const anneau = (n) => `<span class="an" style="--v:${n}" title="${n} sur 100"><b>${n}</b><span class="lu"> sur 100</span></span>`;
export const libelleSuivre = (oui) => `${ic('suivre')}${oui ? 'Suivie' : 'Suivre'}`;

/** Compatibilité sur 100 : métier 40, expérience 20, lieu 15, langue 10, éligibilité 15. */
export function noter(o, pr) {
  const c = [], add = (k, pts, max, n) => c.push({ k, pts, max, n });
  const coeur = pr.m.includes(o.m[0]), autre = o.m.find((m) => pr.m.includes(m));
  add('Métier', coeur ? 40 : autre !== undefined ? 28 : 6, 40, coeur ? `${METIERS[o.m[0]]} : le cœur du poste` : autre !== undefined ? `${METIERS[autre]} : une partie du poste` : `${METIERS[o.m[0]]} : hors de vos métiers`);
  const manque = o.x === null ? null : o.x - pr.x, an = (n) => `${n} an${n > 1 ? 's' : ''}`;
  add('Expérience', manque === null ? 12 : manque <= 0 ? 20 : manque === 1 ? 12 : manque <= 3 ? 6 : 0, 20, manque === null ? "Durée à vérifier dans l'annonce" : manque <= 0 ? `${an(o.x)} demandé${o.x > 1 ? 's' : ''}, vous en avez ${pr.x}` : `Il vous manque ${an(manque)} sur les ${o.x} demandés`);
  const ici = o.p.includes(pr.res), voisin = PAR_ISO[pr.res] && o.p.some((p) => PAR_ISO[p].region === PAR_ISO[pr.res].region);
  add('Lieu', ici ? 15 : voisin ? 11 : 5, 15, ici ? 'Dans votre pays de résidence' : voisin ? 'Dans votre région' : 'Hors de votre région');
  const abs = (o.l ?? []).filter((l) => !pr.lg.includes(l));
  add('Langue', !o.l ? 6 : abs.length ? 0 : 10, 10, !o.l ? "À vérifier dans l'annonce" : abs.length ? `Langue demandée manquante : ${liste(abs.map((l) => LANGUE[l]))}` : `Vous parlez : ${liste(o.l.map((l) => LANGUE[l]))}`);
  const q = eligible(o, pr);
  add('Éligibilité', q.pts, 15, q.n);
  return { c, bloque: q.bloque, total: c.reduce((s, x) => s + x.pts, 0) };
}
function eligible(o, pr) {
  const e = o.e, ok = (n, pts = 15) => ({ pts, n, bloque: false }), non = (n) => ({ pts: 0, n, bloque: true });
  if (!e) return ok('Condition de nationalité à vérifier', 8);
  if (e.n) return ok(e.n, 8);
  const noms = () => nomPays(e.pays);
  if (e.k === 'tous') return ok('Ouvert à toutes les nationalités');
  if (e.k === 'intl') return ok('Poste international, en principe ouvert à toutes les nationalités', 13);
  if (e.k === 'ua') return PAR_ISO[pr.nat] ? ok("Ouvert aux pays membres de l'Union africaine") : non("Réservé aux pays membres de l'Union africaine");
  if (e.k === 'sauf') return e.pays.includes(pr.nat) ? non(`Fermé aux ressortissants : ${noms()}`) : ok(`Ouvert à votre nationalité (pays exclu : ${noms()})`);
  const qui = `${e.regle ? 'Recrutement national' : 'Réservé'} : ressortissants${e.res ? ' ou résidents autorisés' : ''}, ${noms()}`;
  if (e.pays.includes(pr.nat)) return ok(qui);
  return e.res && e.pays.includes(pr.res) ? ok(`${qui}. Vérifiez votre droit au travail`, 10) : non(qui);
}
export const phraseEligible = (o) => (!o.e ? 'À vérifier dans l\'annonce' : o.e.n ?? { tous: 'Toutes nationalités', intl: 'Toutes nationalités, en principe', ua: "Pays membres de l'Union africaine", sauf: `Toutes, sauf ${nomPays(o.e.pays ?? [])}`, seul: `${nomPays(o.e.pays ?? [])}${o.e.res ? ' (ressortissants ou résidents)' : ' (ressortissants)'}` }[o.e.k]);

export function blocScore(o, pr, racine = '') {
  if (!pr) return `<div class="score vide">${ic('cible')}<p>Ce poste est-il pour vous ? Cinq réponses suffisent pour le savoir.</p><a class="btn clair" href="${racine}#profil">Créer mon profil</a></div>`;
  const n = noter(o, pr);
  return `<div class="score${n.bloque ? ' non' : ''}"><div class="tete"><h3>${n.bloque ? "Vous n'êtes pas éligible" : n.total >= 75 ? 'Très proche de votre profil' : n.total >= 55 ? 'Assez proche de votre profil' : 'Éloignée de votre profil'}</h3>${n.bloque ? ic('non') : anneau(n.total)}</div>${n.c.map((x) => `<div class="crit"><span>${x.k}</span><i aria-hidden="true"><i style="width:${Math.round((x.pts / x.max) * 100)}%"></i></i><small>${esc(x.n)}</small></div>`).join('')}</div>`;
}
/** Texte à partager : le poste, l'employeur et un seul lieu, la date limite, le lien de la fiche. */
export const message = (o, site) => `*${o.t}*\n${o.o}, ${o.v || nomPays(o.p)}${o.v && o.p.length === 1 ? ` (${nomPays(o.p)})` : ''}\n${PORTEE[o.po] ? `${PORTEE[o.po][1]}\n` : ''}${o.fin ? `Date limite : ${dateFr(o.fin)}\n` : ''}${o.slug && site ? `${site}offre/${o.slug}/` : o.u}`;
/** Fiche complète d'une offre. `niveau` : titre h1 sur sa propre page, h2 dans la liste. */
export function fiche(o, { pr = null, suivie = false, racine = '', niveau = 2, site = '' } = {}) {
  const n = restants(o.fin), faits = [
    ['lieu', 'Lieu', lieu(o)], ['date', 'Date limite', o.fin ? dateFr(o.fin) : 'Non affichée'], ['gens', 'Qui peut postuler', phraseEligible(o)],
    ['experience', 'Expérience', o.x === null ? "À vérifier dans l'annonce" : `${o.x} an${o.x > 1 ? 's' : ''} ou plus`], ['langue', 'Langues demandées', o.l ? liste(o.l.map((l) => LANGUE[l])) : "À vérifier dans l'annonce"], ['poste', 'Métier', METIERS[o.m[0]]]];
  const cts = [TYPES[o.type], o.g, o.ct].filter((v, i, a) => v && a.indexOf(v) === i && !(i === 2 && simple(a[0]).includes(simple(v))));
  const msg = message(o, site);
  return `<div class="chapeau">${vignette(o)}<div><h${niveau} class="titre">${esc(o.t)}</h${niveau}><p class="org">${esc(o.o)}</p></div></div>
<div class="etiquettes">${PORTEE[o.po] ? `<span class="po ${o.po}">${PORTEE[o.po][1]}</span>` : '<span class="po">National ou international : non précisé</span>'}${cts.map((c) => `<span class="et">${esc(c)}</span>`).join('')}<span class="j${urgence(n)}">${ic('horloge')}${dans(n)}</span></div>
${PORTEE[o.po] ? `<p class="note">${PORTEE[o.po][1]} : ${PORTEE[o.po][2]}</p>` : ''}
<dl>${faits.map(([i, k, v]) => `<div>${ic(i)}<dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
<div class="actions"><a class="btn" href="${lien(o.u)}" target="_blank" rel="noopener">${o.r ? `Voir l'annonce sur ${esc(o.r)}` : 'Postuler sur le site officiel'}${ic('sortie')}</a><button class="btn clair" data-suivre="${esc(o.id)}" aria-pressed="${suivie}">${libelleSuivre(suivie)}</button><a class="btn clair" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${ic('whatsapp')}Partager sur WhatsApp</a></div>
<p class="note">${o.r ? `Offre lue sur ${esc(o.r)}, un site relais. Confirmez-la sur le site de l'employeur avant de postuler.` : "Le lien mène au site de recrutement de l'employeur."}${o.fin ? ` <button class="lien" data-agenda="${esc(o.id)}">${ic('agenda')}Ajouter la date limite à mon agenda</button>` : ''}</p>
<div data-score>${blocScore(o, pr, racine)}</div>
${o.d ? `<h3>La mission</h3><p class="mission"${o.dl === 'fr' ? '' : ` lang="${esc(o.dl)}"`}>${esc(o.d)}</p>${o.c ? '' : `<p class="note">Court extrait${o.dl === 'en' ? ', en anglais comme dans' : ' de'} l'annonce. Le texte complet est sur le site de l'employeur.</p>`}` : ''}
${o.c ? `<h3>Ce qui est demandé</h3><p>${esc(o.c)}</p>` : ''}`;
}
export function ligne(o, { pr = null, sel = false, href = `#offre-${o.id}`, racine = '' } = {}) {
  const s = pr && noter(o, pr);
  return `<a class="ligne" href="${esc(href)}"${sel ? ' aria-current="true"' : ''}>${vignette(o)}<span class="q"><b title="${esc(o.t)}">${esc(o.t)}</b><small class="ou">${drapeau(o, racine)}<span>${esc([o.o, o.g, lieu(o)].filter(Boolean).join(', '))}${PORTEE[o.po] ? ` <span class="po ${o.po}">${PORTEE[o.po][0]}</span>` : ''}</span></small></span><span class="fin">${cloture(o)}${s ? (s.bloque ? '<span class="nonel">Non éligible</span>' : anneau(s.total)) : ''}</span></a>`;
}
export const tableau = (os, href = (o) => `#offre-${o.id}`) => os.map((o) => `<a class="depart" href="${esc(href(o))}">${vignette(o)}<span class="q"><b>${esc(o.t)}</b><small class="ou">${drapeau(o, '')}${esc([o.v || nomPays(o.p), o.o].join(', '))}</small></span>${cloture(o)}</a>`).join('');
