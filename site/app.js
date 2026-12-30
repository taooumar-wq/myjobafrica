// Application côté visiteur. Aucune donnée ne quitte le navigateur : profil et suivi restent dans localStorage.
import { FAMILLES, METIERS, PAR_ISO, anneau, blocScore, dans, dateFr, esc, fiche, ic, libelleSuivre, lien, lieu, ligne, noter, ouverte, restants, simple, tableau, vignette } from './commun.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const garde = { lire(k, d) { try { return JSON.parse(localStorage.getItem(`mja.${k}`)) ?? d; } catch { return d; } }, ecrire(k, v) { try { localStorage.setItem(`mja.${k}`, JSON.stringify(v)); } catch { /* navigation privée */ } } };
const VIDE = { m: [], x: 3, nat: '', res: '', lg: ['fr'] };
let brouillon = { ...VIDE, ...garde.lire('profil', {}) }, suivi = garde.lire('suivi', {});
const profil = () => (brouillon.m.length && brouillon.nat && brouillon.res ? brouillon : null);
const ETAPES = ['À postuler', 'Postulé', 'Entretien', 'Réponse reçue'];
let offres = [], charge = false, vue = 'accueil', choisie = null, max = 20;
const F0 = { q: '', pays: '', metier: '', tri: '', fam: '', type: '', po: '', recent: false, vite: false, eligible: false, neuves: false };
let f = { ...F0 };
// Offres déjà affichées sur cet appareil : `avant` sert de repère toute la journée, `ids` prépare la prochaine visite.
let connues = null;
const neuve = (o) => !!connues && !connues.has(o.id);
function visite() {
  const j = new Date().toLocaleDateString('sv'), v = garde.lire('visite', null), avant = v ? (v.jour === j ? v.avant : v.ids) : null;
  connues = avant ? new Set(avant) : null;
  garde.ecrire('visite', { jour: j, avant, ids: offres.map((o) => o.id) });
}
const parId = (id) => offres.find((o) => o.id === id);
const large = matchMedia('(min-width: 900px)');
const accueil = !!$('[data-vue]');

function suivre(o) {
  if (suivi[o.id]) delete suivi[o.id]; else suivi[o.id] = { e: 0, t: o.t, o: o.o, v: lieu(o), fin: o.fin, u: o.u };
  garde.ecrire('suivi', suivi); compteur();
}
function compteur() { const n = Object.keys(suivi).length; $$('[data-nb-suivi]').forEach((e) => { e.textContent = n ? ` (${n})` : ''; }); }
function agenda(o) {
  const d = o.fin.replace(/-/g, ''), plat = (t) => t.replace(/([\\;,])/g, '\\$1').replace(/\n/g, ' ');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MyJobAfrica//FR', 'BEGIN:VEVENT', `UID:${o.id}@myjobafrica`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${d}`, `SUMMARY:${plat(`Date limite : ${o.t}`)}`, `DESCRIPTION:${plat(`${o.o}. ${o.u}`)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Date limite', 'TRIGGER:-P2D', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'date-limite.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function filtrer() {
  const pr = profil(), mots = simple(f.q).split(/\s+/).filter(Boolean), sem = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const r = offres.filter((o) => ouverte(o) && mots.every((m) => o.cherche.includes(m)) && (!f.pays || (f.pays.length === 1 ? o.p.some((p) => PAR_ISO[p].region === f.pays) : o.p.includes(f.pays)))
    && (f.metier === '' || o.m.includes(+f.metier)) && (!f.fam || o.f === f.fam) && (!f.type || o.type === f.type) && (!f.po || o.po === f.po)
    && (!f.neuves || neuve(o)) && (!f.recent || (o.pub ?? '') >= sem) && (!f.vite || (o.fin && restants(o.fin) <= 7)) && (!f.eligible || !pr || !noter(o, pr).bloque));
  const fin = (o) => o.fin ?? '9999', tri = f.tri || (pr ? 'score' : 'recent');
  if (tri === 'recent') return r.sort((a, b) => (b.pub ?? '').localeCompare(a.pub ?? ''));
  if (tri === 'score' && pr) { const n = new Map(r.map((o) => [o, noter(o, pr)])); return r.sort((a, b) => n.get(a).bloque - n.get(b).bloque || n.get(b).total - n.get(a).total || fin(a).localeCompare(fin(b))); }
  return r.sort((a, b) => fin(a).localeCompare(fin(b)));
}
function peindreOffres() {
  if (!charge) return;
  const r = filtrer(), pr = profil(), detail = $('#detail'), cible = parId(choisie);
  const cur = cible ?? (large.matches ? r[0] : null), seul = !large.matches && !!cible;
  $('#compte').textContent = `${r.length} offre${r.length > 1 ? 's' : ''} ouverte${r.length > 1 ? 's' : ''}`;
  $('#outils').hidden = seul; $('#colonne').hidden = seul; detail.hidden = !cur;
  $('#liste').innerHTML = r.length ? r.slice(0, max).map((o) => ligne(o, { pr, sel: large.matches && o === cur })).join('') : `<div class="rien">${ic('vide')}<p>Aucune offre ne correspond à cette recherche.</p><button class="btn" data-effacer>Effacer les filtres</button></div>`;
  $('#plus').hidden = r.length <= max;
  if (cur) detail.innerHTML = `${seul ? `<a class="lien retour" href="#offres">${ic('gauche')}Retour aux offres</a>` : ''}${fiche(cur, { pr, suivie: !!suivi[cur.id], site: new URL('./', location.href).href })}`;
  $('[data-filtre=neuves]').hidden = !f.neuves && !offres.some((o) => neuve(o) && ouverte(o));
  $$('[data-filtre]').forEach((b) => { const [k, v] = b.dataset.filtre.split(':'); b.setAttribute('aria-pressed', v ? f[k] === v : f[k]); });
  for (const [id, k] of [['#q', 'q'], ['#pays', 'pays'], ['#metier', 'metier']]) if ($(id).value !== f[k]) $(id).value = f[k];
  const actifs = ['pays', 'metier', 'fam', 'type', 'po', 'recent', 'vite', 'eligible', 'neuves'].filter((k) => f[k]).length; $('#ouvrir-filtres span').textContent = actifs ? `Filtres (${actifs})` : 'Filtres';
  $('#tri').value = f.tri || (pr ? 'score' : 'recent'); $('#tri option[value=score]').disabled = !pr;
}
function peindreAccueil() {
  if (!charge) return;
  const pr = profil(), ouvertes = offres.filter((o) => ouverte(o));
  $('#departs').innerHTML = tableau(ouvertes.filter((o) => o.fin && restants(o.fin) >= 2).sort((a, b) => a.fin.localeCompare(b.fin) || (b.type === 'emploi') - (a.type === 'emploi')).filter((o, i, a) => a.findIndex((x) => x.v === o.v && x.o === o.o) === i).slice(0, large.matches ? 6 : 4));
  const vives = ouvertes.filter(neuve), pour = pr ? vives.filter((o) => { const n = noter(o, pr); return !n.bloque && n.total >= 55; }).length : 0, presse = Object.entries(suivi).filter(([, s]) => s.e === 0 && s.fin && restants(s.fin) >= 0 && restants(s.fin) <= 3), pl = (n, a, b) => `${n} ${n > 1 ? b : a}`;
  const mots = [presse.length && `<p class="alerte">${pl(presse.length, 'offre suivie ferme', 'offres suivies ferment')} dans 3 jours ou moins. <a href="#suivi">Voir mon suivi</a></p>`, vives.length && `<p class="info">${pl(vives.length, 'nouvelle offre', 'nouvelles offres')} depuis votre dernière visite${pour ? `, dont ${pour} ${pour > 1 ? 'proches' : 'proche'} de votre profil` : ''}. <a href="#offres" data-neuves>Les voir</a></p>`].filter(Boolean);
  $('#rappel').hidden = !mots.length; $('#rappel').innerHTML = mots.join('');
  $$('[data-famille-nb]').forEach((e) => { e.textContent = ouvertes.filter((o) => o.f === e.dataset.familleNb).length; });
  if (!pr) return;
  $('#pourvous').classList.remove('pan'); $('.duo').classList.add('plein');
  const n = ouvertes.map((o) => ({ o, n: noter(o, pr) })).filter((x) => !x.n.bloque).sort((a, b) => b.n.total - a.n.total).slice(0, 3);
  $('#pourvous').innerHTML = `<div class="entete"><div><h2>Les plus proches de votre profil</h2><p>${esc(pr.m.map((m) => METIERS[m]).join(', '))}. ${pr.x} an${pr.x > 1 ? 's' : ''} d'expérience.</p></div><a class="btn clair" href="#profil">Modifier mon profil</a></div><div class="cartes">${n.map(({ o, n: s }) => `<a class="carte" href="#offre-${esc(o.id)}"><span class="haut">${vignette(o)}<span class="j${o.fin && restants(o.fin) <= 5 ? ' vite' : ''}">${dans(restants(o.fin))}</span>${anneau(s.total)}</span><strong>${esc(o.t)}</strong><span>${esc(o.o)}, ${esc(lieu(o))}</span><span class="motif">${esc(s.c[0].n)}. ${esc(s.c[4].n)}.</span></a>`).join('')}</div>`;
}
function peindreSuivi() {
  const l = Object.entries(suivi), boite = $('#suivis');
  if (!l.length) { boite.innerHTML = `<div class="rien">${ic('suivre')}<p>Vous ne suivez encore aucune offre. Ouvrez une offre et choisissez « Suivre » : elle apparaîtra ici avec sa date limite.</p><a class="btn" href="#offres">Voir les offres</a></div>`; return; }
  boite.innerHTML = `<div class="colonnes">${ETAPES.map((nom, i) => { const c = l.filter(([, s]) => s.e === i).sort((a, b) => (a[1].fin ?? '9').localeCompare(b[1].fin ?? '9')); return `<section class="e${i}"><h2>${nom}<span>${c.length}</span></h2>${c.map(([id, s]) => { const n = restants(s.fin); return `<div class="fichette"><a href="${parId(id) ? `#offre-${esc(id)}` : lien(s.u)}"${parId(id) ? '' : ' target="_blank" rel="noopener"'}>${esc(s.t)}</a><span>${esc(s.o)}, ${esc(s.v)}</span><span class="j${n !== null && n >= 0 && n <= 5 && i === 0 ? ' vite' : ''}">${s.fin ? (n < 0 ? 'Clôturée' : `Clôture ${dateFr(s.fin).replace(/ \d{4}$/, '')}`) : 'Date non affichée'}</span><select aria-label="Étape : ${esc(s.t)}" data-etape="${esc(id)}">${ETAPES.map((e, k) => `<option value="${k}"${k === i ? ' selected' : ''}>${e}</option>`).join('')}<option value="x">Ne plus suivre</option></select></div>`; }).join('')}</section>`; }).join('')}</div>`;
}
function peindreProfil() {
  $$('[data-metier]').forEach((b) => b.setAttribute('aria-pressed', brouillon.m.includes(+b.dataset.metier)));
  $$('[data-langue]').forEach((b) => b.setAttribute('aria-pressed', brouillon.lg.includes(b.dataset.langue)));
  $('#x').value = brouillon.x; $('#x-txt').textContent = brouillon.x >= 15 ? '15 ans et plus' : `${brouillon.x} an${brouillon.x > 1 ? 's' : ''}`;
  $('#nat').value = brouillon.nat; $('#res').value = brouillon.res;
  const pr = profil(), manque = [!brouillon.m.length && 'un métier', !brouillon.nat && 'votre nationalité', !brouillon.res && 'votre pays de résidence'].filter(Boolean);
  if (!pr) { $('#resultat').innerHTML = `<h2>Vos offres</h2><p>Indiquez ${esc(manque.join(', '))} pour voir les offres qui vous correspondent.</p>`; return; }
  if (!charge) return;
  const n = offres.filter((o) => ouverte(o)).map((o) => ({ o, n: noter(o, pr) })), ok = n.filter((x) => !x.n.bloque), forts = ok.filter((x) => x.n.total >= 75).length;
  $('#resultat').innerHTML = `<h2>${ok.length} offres ouvertes à votre nationalité</h2><p>${forts ? `${forts} ${forts > 1 ? 'sont très proches' : 'est très proche'} de votre profil.` : "Aucune n'est très proche de votre profil aujourd'hui."}</p><div class="apercu">${ok.sort((a, b) => b.n.total - a.n.total).slice(0, 3).map(({ o, n: s }) => `<a href="#offre-${esc(o.id)}">${anneau(s.total)}<span class="q"><b>${esc(o.t)}</b><small>${esc(o.v || lieu(o))}${o.fin ? `, clôture ${dateFr(o.fin).replace(/ \d{4}$/, '')}` : ''}</small></span></a>`).join('')}</div><a class="btn" href="#offres">Voir mes offres</a>`;
}
const PEINDRE = { accueil: peindreAccueil, offres: peindreOffres, suivi: peindreSuivi, profil: peindreProfil };
function router() {
  const h = decodeURIComponent(location.hash.slice(1)), avant = vue;
  choisie = h.startsWith('offre-') ? h.slice(6) : null;
  vue = choisie ? 'offres' : PEINDRE[h] ? h : 'accueil';
  if (choisie && charge && !parId(choisie)) choisie = null;
  $$('[data-vue]').forEach((s) => { s.hidden = s.dataset.vue !== vue; });
  $$('[data-nav]').forEach((a) => (a.dataset.nav === vue ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  document.body.dataset.actif = vue;
  PEINDRE[vue]();
  if (avant !== vue || (choisie && !large.matches)) scrollTo(0, 0);
}
function profilChange() { garde.ecrire('profil', brouillon); peindreProfil(); }
const bascule = (l, v) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);

document.addEventListener('click', (e) => {
  const b = e.target.closest('button,a'); if (!b) return;
  const d = b.dataset, unique = () => { const t = $('#offre-json'); return t ? JSON.parse(t.textContent) : null; };
  if (d.suivre) { const o = parId(d.suivre) ?? unique(); if (!o) return; suivre(o); b.setAttribute('aria-pressed', !!suivi[o.id]); b.innerHTML = libelleSuivre(!!suivi[o.id]); }
  else if (d.agenda) agenda(parId(d.agenda) ?? unique());
  else if (d.filtre) { const [k, v] = d.filtre.split(':'); if (k === 'eligible' && !profil()) { location.hash = 'profil'; return; } f[k] = v ? (f[k] === v ? '' : v) : !f[k]; neuf(); }
  else if ('effacer' in d) { f = { ...F0, tri: f.tri }; neuf(); }
  else if ('neuves' in d) { f = { ...F0, neuves: true }; max = 20; }
  else if (d.copier) copier(b, $(`#${d.copier}`));
  else if (d.famille) { f = { ...F0, fam: d.famille }; max = 20; }
  else if (d.metier) { brouillon.m = bascule(brouillon.m, +d.metier); profilChange(); }
  else if (d.langue) { brouillon.lg = bascule(brouillon.lg, d.langue); profilChange(); }
  else if (b.id === 'ouvrir-filtres') b.setAttribute('aria-expanded', $('#outils').classList.toggle('ouvert'));
  else if (b.id === 'plus') { max += 20; peindreOffres(); }
});
async function copier(b, e) {
  const t = b.textContent;
  try { await navigator.clipboard.writeText(e.value ?? e.href); b.textContent = 'Copié'; } catch { b.textContent = 'Copie impossible'; }
  setTimeout(() => { b.textContent = t; }, 2000);
}
function neuf() { max = 20; if (choisie) history.replaceState(null, '', '#offres'); choisie = null; peindreOffres(); }

if (accueil) {
  $('#recherche').addEventListener('submit', (e) => { e.preventDefault(); f = { ...F0, q: $('#q0').value, pays: $('#pays0').value }; max = 20; location.hash = 'offres'; if (vue === 'offres') peindreOffres(); });
  $('#q').addEventListener('input', (e) => { f.q = e.target.value; neuf(); });
  for (const [id, k] of [['#pays', 'pays'], ['#metier', 'metier'], ['#tri', 'tri']]) $(id).addEventListener('change', (e) => { f[k] = e.target.value; neuf(); });
  $('#x').addEventListener('input', (e) => { brouillon.x = +e.target.value; profilChange(); });
  $('#nat').addEventListener('change', (e) => { brouillon.nat = e.target.value; if (!brouillon.res && PAR_ISO[brouillon.nat]) brouillon.res = brouillon.nat; profilChange(); });
  $('#res').addEventListener('change', (e) => { brouillon.res = e.target.value; profilChange(); });
  $('#suivis').addEventListener('change', (e) => { const id = e.target.dataset.etape; if (!id) return; if (e.target.value === 'x') delete suivi[id]; else suivi[id].e = +e.target.value; garde.ecrire('suivi', suivi); compteur(); peindreSuivi(); });
  addEventListener('hashchange', router);
  large.addEventListener('change', () => PEINDRE[vue]());
  const p = new URLSearchParams(location.search); if (p.get('pays')) f.pays = p.get('pays'); if (p.get('q')) f.q = p.get('q'); if (METIERS[p.get('metier')] && p.get('metier')) f.metier = p.get('metier');
  router();
  fetch('offres.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((l) => {
    offres = l.map((o) => ({ ...o, cherche: simple([o.t, o.o, o.v, o.g, o.ct, FAMILLES[o.f], ...o.p.flatMap((p) => [PAR_ISO[p].nom, ...PAR_ISO[p].noms]), ...o.m.map((m) => METIERS[m])].join(' ')) }));
    visite(); charge = true; router();
  }).catch(() => { $('#compte').textContent = "Les offres n'ont pas pu être chargées"; $('#liste').innerHTML = '<div class="rien"><p>Vérifiez votre connexion, puis rechargez la page.</p></div>'; });
} else if ($('#offre-json')) {
  const o = JSON.parse($('#offre-json').textContent), racine = document.body.dataset.racine;
  $('[data-score]').innerHTML = blocScore(o, profil(), racine);
  const b = $('[data-suivre]'); if (suivi[o.id]) { b.setAttribute('aria-pressed', 'true'); b.innerHTML = libelleSuivre(true); }
  if (!ouverte(o)) $('#fermee').hidden = false;
} else if ($('#flux')) {
  const s = $('#flux'), a = $('#flux-lien'), montrer = () => { a.href = new URL(s.value ? `../flux/${s.value}.xml` : '../flux.xml', location.href).href; a.textContent = a.href; };
  const v = new URLSearchParams(location.search).get('flux'); if ([...s.options].some((o) => o.value === v)) s.value = v;
  s.addEventListener('change', montrer); montrer();
} else if (/\/offre\//.test(location.pathname) && !$('[data-close]')) {
  // Lien partagé dont l'adresse a changé depuis (titre complété) : la fin de l'adresse suffit à retrouver l'offre.
  const racine = document.body.dataset.racine, fin = location.pathname.split('/').filter(Boolean).pop().split('-').pop();
  fetch(`${racine}offres.json`).then((r) => r.json()).then((l) => { const c = l.filter((o) => o.slug.split('-').pop() === fin); if (c.length === 1 && /\d/.test(fin)) location.replace(`${racine}offre/${c[0].slug}/`); }).catch(() => {});
}
compteur();
