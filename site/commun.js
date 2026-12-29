// Code partagé par la construction du site et par le navigateur : calcul du score et rendu des fiches.
import { PAR_ISO, REGIONS, simple } from './pays.js';
import { METIERS } from './metiers.js';

export { PAR_ISO, REGIONS, METIERS, simple };
export const FAMILLES = { onu: 'Nations Unies', ong: 'ONG et but non lucratif', reg: 'Institutions régionales', int: 'Organisations internationales' };
export const TYPES = { emploi: 'Emploi', consultance: 'Consultance', stage: 'Stage ou volontariat' };
export const LANGUE = { fr: 'français', en: 'anglais', pt: 'portugais', ar: 'arabe', es: 'espagnol', sw: 'swahili', am: 'amharique', rw: 'kinyarwanda', so: 'somali', ti: 'tigrinya', om: 'oromo', rn: 'kirundi', ha: 'haoussa', ln: 'lingala' };

export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const lien = (u) => (/^https?:\/\//i.test(u) ? esc(u) : '#');
const jour = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
export const restants = (fin, d = new Date()) => (fin ? Math.round((Date.parse(fin) - jour(d)) / 864e5) : null);
export const dateFr = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/^1 /, '1er ');
export const dans = (n) => (n === null ? 'Date limite non affichée' : n === 0 ? "Clôture aujourd'hui" : n === 1 ? 'Clôture demain' : `${n} jours restants`);
export const court = (n) => (n === null ? '…' : n === 0 ? 'Jour J' : `J-${n}`);
export const nomPays = (p) => (p.length > 3 ? `${p.length} pays d'Afrique` : p.map((c) => PAR_ISO[c].nom).join(', '));
export const lieu = (o) => (o.v ? `${o.v}, ${nomPays(o.p)}` : nomPays(o.p));
export const liste = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} et ${a.at(-1)}` : a[0] ?? '');
export const ouverte = (o, d) => o.fin === null || restants(o.fin, d) >= 0;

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
  if (!pr) return `<div class="score vide"><p>Ce poste est-il pour vous ? Cinq réponses suffisent pour le savoir.</p><a class="btn clair" href="${racine}#profil">Créer mon profil</a></div>`;
  const n = noter(o, pr);
  return `<div class="score"><div class="tete"><h3>${n.bloque ? "Vous n'êtes pas éligible" : n.total >= 75 ? 'Très proche de votre profil' : n.total >= 55 ? 'Assez proche de votre profil' : 'Éloignée de votre profil'}</h3>${n.bloque ? '' : `<b>${n.total} / 100</b>`}</div>${n.c.map((x) => `<div class="crit"><span>${x.k}</span><i aria-hidden="true"><i style="width:${Math.round((x.pts / x.max) * 100)}%"></i></i><small>${esc(x.n)}</small></div>`).join('')}</div>`;
}
/** Texte à partager : le poste, l'employeur et un seul lieu, la date limite, le lien de la fiche. */
export const message = (o, site) => `*${o.t}*\n${o.o}, ${o.v || nomPays(o.p)}${o.v && o.p.length === 1 ? ` (${nomPays(o.p)})` : ''}\n${o.fin ? `Date limite : ${dateFr(o.fin)}\n` : ''}${o.slug && site ? `${site}offre/${o.slug}/` : o.u}`;
/** Fiche complète d'une offre. `niveau` : titre h1 sur sa propre page, h2 dans la liste. */
export function fiche(o, { pr = null, suivie = false, racine = '', niveau = 2, site = '' } = {}) {
  const n = restants(o.fin), faits = [
    ['Lieu', lieu(o)], ['Contrat', [TYPES[o.type], o.g, o.ct].filter((v, i, a) => v && a.indexOf(v) === i && !(i === 2 && simple(a[0]).includes(simple(v)))).join(', ')],
    ['Clôture', o.fin ? `${dateFr(o.fin)} (${dans(n).toLowerCase()})` : 'Date non affichée'], ['Qui peut postuler', phraseEligible(o)],
    ['Expérience', o.x === null ? "À vérifier dans l'annonce" : `${o.x} an${o.x > 1 ? 's' : ''} ou plus`], ['Langues demandées', o.l ? liste(o.l.map((l) => LANGUE[l])) : "À vérifier dans l'annonce"]];
  const msg = message(o, site);
  return `<h${niveau} class="titre">${esc(o.t)}</h${niveau}><p class="org">${esc(o.o)}</p>
<dl>${faits.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
<div class="actions"><a class="btn" href="${lien(o.u)}" target="_blank" rel="noopener">${o.r ? `Voir l'annonce sur ${esc(o.r)}` : 'Postuler sur le site officiel'}</a><button class="btn clair" data-suivre="${esc(o.id)}" aria-pressed="${suivie}">${suivie ? 'Suivie' : 'Suivre'}</button><a class="btn clair" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Partager sur WhatsApp</a></div>
<p class="note">${o.r ? `Offre lue sur ${esc(o.r)}, un site relais. Confirmez-la sur le site de l'employeur avant de postuler.` : "Le lien mène au site de recrutement de l'employeur."}${o.fin ? ` <button class="lien" data-agenda="${esc(o.id)}">Ajouter la date limite à mon agenda</button>` : ''}</p>
<div data-score>${blocScore(o, pr, racine)}</div>
${o.d ? `<h3>La mission</h3><p${o.dl === 'fr' ? '' : ` lang="${esc(o.dl)}"`}>${esc(o.d)}</p>${o.c ? '' : `<p class="note">Court extrait${o.dl === 'en' ? ', en anglais comme dans' : ' de'} l'annonce. Le texte complet est sur le site de l'employeur.</p>`}` : ''}
${o.c ? `<h3>Ce qui est demandé</h3><p>${esc(o.c)}</p>` : ''}`;
}
export function ligne(o, { pr = null, sel = false, href = `#offre-${o.id}` } = {}) {
  const n = restants(o.fin), s = pr && noter(o, pr);
  return `<a class="ligne" href="${esc(href)}"${sel ? ' aria-current="true"' : ''}><span class="j${n !== null && n <= 5 ? ' vite' : ''}" title="${dans(n)}"><span class="lu">${dans(n)}</span><span aria-hidden="true">${court(n)}</span></span><span class="q"><b>${esc(o.t)}</b><small>${esc([o.o, o.g, lieu(o)].filter(Boolean).join(', '))}</small></span>${s ? `<span class="s${s.bloque ? ' non' : ''}">${s.bloque ? 'Non éligible' : `${s.total}/100`}</span>` : ''}</a>`;
}
export const tableau = (os, href = (o) => `#offre-${o.id}`) => os.map((o) => `<a class="depart" href="${esc(href(o))}"><b>${esc(o.v || nomPays(o.p))}</b><span>${esc(o.t)}<small>${esc([o.o, o.g].filter(Boolean).join(', '))}</small></span><em><span class="lu">${dans(restants(o.fin))}</span><span aria-hidden="true">${court(restants(o.fin))}</span></em></a>`).join('');
