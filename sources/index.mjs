// Un lecteur par système de recrutement. Chacun renvoie des annonces brutes : { ref, titre, lieu, pays?, corps, fin?, pub?, url, contrat?, grade?, org? }.
// `connus` contient les références lues récemment : leur fiche n'est pas relue, ce qui évite de charger les sites.
import { lire } from '../lib/reseau.mjs';
import { paysDans, PAR_ISO, simple } from '../lib/pays.mjs';
import { texte, date, dateLimite, jourUTC } from '../lib/lecture.mjs';
import { reliefweb } from './reliefweb.mjs';

const ld = (html) => { for (const m of html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)) try { const j = JSON.parse(m[1]); if (j['@type'] === 'JobPosting' || j.title) return j; } catch { /* bloc illisible */ } return null; };
const locs = (xml) => [...xml.matchAll(/<loc>\s*(.*?)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));

/** Valeur d'une fiche « Libellé : valeur », que la valeur soit sur la même ligne ou la suivante. */
const champ = (t, noms) => t.match(new RegExp(`(?:^|\\n)\\s*(?:${noms})\\s*:?\\s*\\n?\\s*:?\\s*\\n?\\s*([^\\n]{1,80})`, 'i'))?.[1].trim() ?? '';
const meta = (h, n) => texte(h.match(new RegExp(`(?:itemprop|property|name)="${n}"[^>]*content="([^"]*)"`))?.[1] ?? '');

export const LECTEURS = {
  reliefweb,
  // SAP SuccessFactors : Union africaine, CICR, UNESCO, OIT, Plan International, Enabel, LuxDev…
  async successfactors(s, connus) {
    const urls = locs(await lire(`https://${s.hote}/sitemap.xml`)).filter((u) => u.includes('/job/')).map((u) => u.replace(/&apos;/g, "'"));
    return suite(urls, (u) => u.match(/(\d+)\/?$/)?.[1] ?? u, connus, async (u, ref) => {
      const html = await lire(u, { delai: 1500 }), page = texte(html), i = html.indexOf('schema.org/JobPosting');
      const corps = i > 0 ? texte(`<p${html.slice(i)}`) : page, adresse = meta(html, 'streetAddress');
      const codes = adresse.split(/[,\s]+/).filter((c) => /^[A-Z]{2}$/.test(c) && PAR_ISO[c]);
      const lieu = adresse.replace(/\s*\([A-Z]{2,4}\)/, '') || champ(page, "Localisation de l'emploi \\(Pays\\)|Job Location \\(Country\\)|Location|Duty Station|Lieu d'affectation");
      const chemin = decodeURIComponent(u.split('/job/')[1].split('/')[0]), titre = (meta(html, 'og:title') || texte(html.match(/<title>([^<]*)/)?.[1])).replace(/\s*(Job Details|Détails du poste).*$/, '');
      const pays = [codes, paysDans(lieu), /^[A-Z]{2}\b/.test(adresse) ? [] : paysDans(chemin)].find((l) => l.length) ?? [];
      const contrat = champ(page, 'Type of contract|Contract type|Type de contrat|Category|Employment Type');
      return { ref, titre, lieu: pays.length && paysDans(lieu).length ? lieu : '', pays, corps, fin: jourUTC(meta(html, 'validThrough')) ?? dateLimite(page, true), pub: jourUTC(meta(html, 'datePosted')) ?? date(champ(page, 'Date de début de publication|Posting Start Date|Publication date'), true), url: u, contrat, local: /^national$/i.test(contrat), grade: champ(page, 'Grade|Level|Classe').replace(/^(GS?|NO|P|D)\s?-?([A-E\d])\b/, '$1-$2') };
    });
  },
  // GestMax : Expertise France. La liste donne déjà le pays ; seules les fiches africaines sont ouvertes.
  async gestmax(s, connus) {
    const vues = new Map();
    for (let p = 1; p <= 40; p++) {
      const blocs = (await lire(`https://${s.hote}/search/list/page-${p}`, { delai: 1500 })).split('list-group-item cell').slice(1), avant = vues.size;
      for (const b of blocs) {
        const u = b.match(/href="([^"?]*\/(\d+)\/1\/[^"?]*)/), pays = paysDans([...b.matchAll(/class="country">[\s\S]*?<strong>([^<]*)/g)].map((m) => texte(m[1])).join(', '));
        if (u && pays.length) vues.set(u[2], { u: u[1], pays, titre: texte(b.match(/<h2[^>]*>([\s\S]*?)<span/)?.[1]), contrat: texte(b.match(/listdiv-value">([^<]*)/)?.[1]) });
        else if (u) vues.set(u[2], null);
      }
      if (vues.size === avant) break;
    }
    return suite([...vues].filter(([, v]) => v), ([ref]) => ref, connus, async ([, v], ref) => {
      const page = texte(await lire(v.u, { delai: 1500 })), i = page.indexOf('Description de la mission');
      return { ref, titre: v.titre, lieu: '', pays: v.pays, corps: i > 0 ? page.slice(i) : page, fin: dateLimite(page, true), pub: date(page.match(/Mis en ligne le\s*:?\s*([\d/]+)/)?.[1] ?? '', true), url: v.u, contrat: /prestation|CDDU/i.test(v.contrat) ? `Consultance ${v.contrat}` : v.contrat };
    });
  },
  async greenhouse(s) {
    const { jobs } = await lire(`https://boards-api.greenhouse.io/v1/boards/${s.compte}/jobs?content=true`, { json: true });
    return jobs.map((j) => {
      const corps = texte(j.content), lieu = j.location?.name ?? '';
      let pays = paysDans(lieu);
      if (!pays.length) pays = paysDans((j.offices ?? []).map((o) => o.name).join(', '));
      if (!pays.length && /countr(y|ies) of operation|flexible/i.test(lieu)) pays = paysDans(j.title);
      const contrat = (j.metadata ?? []).find((m) => m.name === 'Employment Type')?.value;
      return { ref: String(j.id), titre: j.title, lieu, pays, corps, fin: date(j.application_deadline ?? '') ?? dateLimite(corps), pub: j.first_published?.slice(0, 10), url: j.absolute_url, contrat: typeof contrat === 'string' ? contrat : '' };
    });
  },
  async workable(s) {
    const { jobs } = await lire(`https://apply.workable.com/api/v1/widget/accounts/${s.compte}?details=true`, { json: true });
    return jobs.map((j) => {
      const corps = texte(j.description), iso = (j.locations ?? []).map((l) => l.countryCode).filter((c) => PAR_ISO[c]);
      return { ref: j.shortcode, titre: j.title, lieu: j.city || j.country, pays: [...new Set(iso.length ? iso : paysDans(j.country))], corps, fin: dateLimite(corps), pub: j.published_on, url: j.url, contrat: j.employment_type, appoint: j.function };
    });
  },
  // Workday (HCR, Fondation Gates) surveille de près les robots. Le plan du site donne déjà le poste, la ville et le pays de chaque
  // offre ouverte : toutes sont publiées tout de suite, puis quelques fiches sont lues chaque jour, lentement, pour ajouter les détails.
  async workday(s, connus) {
    return chacunSonTour(async () => {
      const urls = locs(await lire(`https://${s.hote}/${s.site}/siteMap.xml`, { pause: 45000 })).filter((u) => paysDans(cheminWorkday(u)).length);
      let reste = s.parJour ?? 20, partiel = '';
      const out = [];
      for (const u of urls) {
        const ref = u.split('_').pop();
        if (connus.has(ref)) { out.push({ ref, connu: true }); continue; }
        const bref = brefWorkday(u, ref);
        if (reste-- <= 0 || partiel) { out.push(bref); continue; }
        try { out.push(ficheWorkday(await lire(u, { delai: s.delai ?? 15000, pause: 45000 }), u, ref, s) ?? bref); } catch (e) { out.push(bref); if (e.status === 429) partiel = e.message; }
      }
      return Object.assign(out, partiel && { partiel });
    });
  },
  // BCEAO (tzportal) : la page des offres charge sa liste par un formulaire public.
  async tzportal(s, connus) {
    const liste = await lire(`https://${s.hote}/fr/m/jobs/ajax/jobs`, { post: { 'data-module': 'jobs', 'data-script': 'jobs', 'data-display': 'cards', 'data-limit': '120', 'data-gets': '{"contentType":"page","lang":"fr","page":"jobs"}' } });
    if (!/puzzle-table|job-description|aucun/i.test(liste)) throw new Error('liste illisible');
    const cartes = liste.split('<!--begin::Card-->').slice(1).map((c) => ({ ref: c.match(/\/fr\/jobs\/([\w-]+)/)?.[1], titre: texte(c.match(/font-size-h4[^>]*>([\s\S]*?)<\/a>/)?.[1]), lieu: texte(c.match(/<span class="text-muted[^>]*>([\s\S]*?)<\/span>/)?.[1]), contrat: texte(c.match(/job-contract-type"[^>]*>([\s\S]*?)<\/span>/)?.[1]), fin: dateLimite(texte(c), true) ?? date(texte(c.match(/job-description">([\s\S]*?)<\/div>/)?.[1]), true) })).filter((c) => c.ref);
    return suite(cartes, (c) => c.ref, connus, async (c) => {
      const url = `https://${s.hote}/fr/jobs/${c.ref}`, h = await lire(url, { delai: 2000 });
      const corps = texte(h.match(/<div class="single-job-form">([\s\S]*?)<\/form>/)?.[1] ?? '');
      return { ...c, pays: paysDans(c.lieu).length ? paysDans(c.lieu) : s.siege, corps, fin: c.fin ?? dateLimite(corps, true), url };
    });
  },
  // UEMOA : liste et fiches simples. robots.txt autorise la lecture ; on garde les 10 secondes demandées par le site principal.
  async uemoa(s, connus) {
    const liste = await lire(`https://${s.hote}/offers`, { delai: 10000 });
    if (!/offres? disponible|Offres d'emploi/i.test(liste)) throw new Error('liste illisible');
    const cartes = liste.split(/<a (?=[^>]*href="\/offer\/)/).slice(1).map((c) => ({ ref: c.match(/\/offer\/(\w+)/)[1], fin: date(c.match(/Jusqu'au ([\d/]+)/)?.[1] ?? '', true) })).filter((c) => c.fin);
    return suite(cartes, (c) => c.ref, connus, async (c) => {
      const url = `https://${s.hote}/offer/${c.ref}`, t = texte(await lire(url, { delai: 10000 })), lieu = champ(t, 'Lieu du poste'), i = t.search(/\n\s*Description\s*\n/);
      return { ref: c.ref, titre: champ(t, 'Poste à pourvoir'), lieu, pays: paysDans(lieu).length ? paysDans(lieu) : s.siege, corps: t.slice(Math.max(i, 0)), fin: c.fin, url, contrat: champ(t, "Type d.engagement") };
    });
  },
  // BOAD (DigitalRecruiters) : le plan du site ne contient que les offres ouvertes ; il est vide quand rien n'est à pourvoir.
  async digitalrecruiters(s, connus) {
    const xml = await lire(`https://${s.hote}/fr/sitemap.xml`, { delai: 10000 });
    if (!xml.includes('<urlset')) throw new Error('plan du site illisible');
    const urls = locs(xml).filter((u) => /\/annonces?\/./.test(u));
    return suite(urls, (u) => u.match(/\/(\d+)/)?.[1] ?? u.split('/').pop(), connus, async (u, ref) => {
      const h = await lire(u, { delai: 10000 }), j = ld(h);
      if (!j) return null;
      const lieu = [j.jobLocation].flat()[0]?.address?.addressLocality ?? '', corps = texte(j.description), p = paysDans(`${lieu} ${[j.jobLocation].flat()[0]?.address?.addressCountry ?? ''}`);
      return { ref, titre: j.title, lieu, pays: p.length ? p : s.siege, corps, fin: dateLimite(texte(h), true) ?? jourUTC(j.validThrough), pub: j.datePosted?.slice(0, 10), url: u, contrat: [j.employmentType].flat().join(' ') };
    });
  },
  // CEDEAO : la page Carrières n'affiche que les postes ouverts, avec leur date de clôture.
  async cedeao(s, connus) {
    const h = await lire(`https://${s.hote}/careers/`, { delai: 3000 });
    const postes = postesCedeao(h);
    if (!postes.length && !/No Job Available/i.test(h)) throw new Error('liste illisible');
    return suite(postes, (p) => p.ref, connus, async (p) => {
      const t = texte(await lire(p.url, { delai: 3000 })), i = t.search(/Role Overview|Role & Responsibilities/i), lieu = champ(t, 'Duty Station'), inst = champ(t, 'Institution');
      const pays = paysDans(lieu).length ? paysDans(lieu) : /WAHO|West African Health/i.test(inst) ? ['BF'] : /GIABA/i.test(inst) ? ['SN'] : s.siege;
      return { ...p, lieu, pays, corps: i > 0 ? t.slice(i).split(/\nShare:/)[0] : '', fin: p.fin ?? dateLimite(t, true), contrat: champ(t, 'STATUS'), grade: champ(t, 'Grade') };
    });
  },
  async unicef(s, connus) {
    // robots.txt de jobs.unicef.org : 5 secondes entre deux lectures.
    const urls = locs(await lire('https://jobs.unicef.org/sitemap.xml', { delai: 5000 })).filter((u) => /\/jobs\/./.test(u) && paysDans(u.split('/jobs/')[1]).length);
    return suite(urls, (u) => u.split('/jobs/')[1], connus, async (u, ref) => {
      const html = await lire(u, { delai: 5000 }), j = ld(html);
      if (!j) return null;
      const corps = texte(j.description), page = texte(html);
      const adr = [j.jobLocation].flat().map((l) => l?.address ?? {});
      const pays = [...new Set(adr.map((a) => (typeof a.addressCountry === 'string' && PAR_ISO[a.addressCountry] ? a.addressCountry : paysDans(a.addressCountry?.name ?? a.addressCountry ?? '')[0])).filter(Boolean))];
      return { ref, titre: j.title, lieu: '', pays: pays.length ? pays : paysDans(j.title), corps, fin: dateLimite(page) ?? jourUTC(j.validThrough), pub: j.datePosted?.slice(0, 10), url: u, contrat: page.match(/\n(Temporary Appointment|Fixed Term Appointment|Consultancy|Internship|Continuing Appointment)/)?.[1] ?? '' };
    });
  },
  async oracle(s, connus) {
    const base = `https://${s.hote}/hcmRestApi/resources/latest`, tous = [];
    for (let d = 0; d < 1000; d += 100) {
      const r = (await lire(`${base}/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=${s.site},limit=100,offset=${d},sortBy=POSTING_DATES_DESC`, { json: true })).items[0];
      tous.push(...(r.requisitionList ?? []));
      if (!r.requisitionList?.length || tous.length >= r.TotalJobsCount) break;
    }
    const codes = (r) => [r.PrimaryLocationCountry, ...(r.secondaryLocations ?? []).map((l) => l.CountryCode)].filter((c) => PAR_ISO[c]);
    return suite(tous.filter((r) => codes(r).length), (r) => r.Id, connus, async (r, ref) => {
      const d = (await lire(`${base}/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=ById;Id=%22${ref}%22,siteNumber=${s.site}`, { json: true })).items[0];
      if (!d) return null;
      const flex = Object.fromEntries((d.requisitionFlexFields ?? []).map((f) => [f.Prompt, f.Value]));
      const corps = texte([d.ExternalDescriptionStr, d.ExternalResponsibilitiesStr, d.ExternalQualificationsStr].filter(Boolean).join('\n'));
      return { ref, titre: d.Title, lieu: d.PrimaryLocation, pays: [...new Set(codes(r))], corps, secours: texte(d.ShortDescriptionStr), fin: jourUTC(d.ExternalPostedEndDate), pub: d.ExternalPostedStartDate?.slice(0, 10), url: `https://${s.hote}/hcmUI/CandidateExperience/en/sites/${s.site}/job/${ref}`, contrat: flex['Contract Type'] ?? d.RequisitionType ?? '', grade: flex.Grade, org: { UNCDF: 'FENU', UNV: 'Volontaires des Nations Unies', UNWOMEN: 'ONU Femmes', 'UN WOMEN': 'ONU Femmes', UNFPA: 'UNFPA' }[String(flex.Agency).toUpperCase()] };
    });
  },
};
/** Lit les fiches nouvelles ; renvoie { ref, connu: true } pour celles déjà lues. Une fiche en échec n'arrête pas les autres ;
 *  si le site demande de ralentir (429), on garde ce qui est lu et le reste attendra la prochaine collecte. */
async function suite(elements, refDe, connus, fiche) {
  const out = []; let echecs = 0, stop = false;
  for (const e of elements) {
    const ref = refDe(e);
    if (stop || connus.has(ref)) { out.push({ ref, connu: true, echec: stop && !connus.has(ref) }); continue; }
    try { const r = await fiche(e, ref); if (r) out.push(r); } catch (err) { out.push({ ref, connu: true, echec: true }); if (err.status === 429 || ++echecs > 5) { stop = true; out.partiel = String(err.message); } }
  }
  return out;
}

// Les sites Workday partagent la même protection : on les lit l'un après l'autre.
let file = Promise.resolve();
const chacunSonTour = (f) => (file = file.then(f, f));
const cheminWorkday = (u) => decodeURIComponent(u.split('/job/')[1]?.split('/')[0] ?? '').replace(/-+/g, ' ');
/** Offre réduite à ce que dit son adresse : « /job/Adre-Chad/Field-Associate_JR2670803-2 ». */
export function brefWorkday(url, ref) {
  const lieu = cheminWorkday(url), pays = paysDans(lieu), noms = pays.flatMap((p) => PAR_ISO[p].noms).sort((a, b) => b.length - a.length);
  const ville = noms.reduce((v, n) => { const i = simple(v).indexOf(n.replace(/-/g, ' ')); return i < 0 ? v : v.slice(0, i) + v.slice(i + n.length); }, lieu).replace(/\b(RB|CO|SO|FO|ACO|MCO|HQ)\b/g, '').replace(/\s+/g, ' ').trim();
  const titre = decodeURIComponent(url.split('/').pop()).replace(/_[^_]*$/, '').replace(/-+$/, '').replace(/--+/g, ', ').replace(/-/g, ' ');
  return { ref, titre, lieu: ville, pays, corps: '', url, bref: true };
}
function ficheWorkday(html, url, ref, s) {
  const j = ld(html);
  if (!j) return null;
  const corps = texte(j.description).replace(/\s(?=(Deadline|Hardship|Family Type|Staff Member|Target Start|Terms of Reference|Standard Job|Organizational|Duties|Minimum Qual|Required|Education|Languages?\b|Relevant|\d\. [A-Z]))/g, '\n');
  const lieu = [j.jobLocation].flat()[0]?.address?.addressLocality ?? '', affil = corps.match(/Affiliate Type\s+([\w -]{2,24}?)\s*\n/)?.[1];
  return { ref, titre: j.title, lieu, pays: paysDans(lieu).length ? paysDans(lieu) : paysDans(cheminWorkday(url)), corps, fin: dateLimite(corps) ?? (s.finOuverte ? null : j.validThrough?.slice(0, 10) ?? null), pub: j.datePosted?.slice(0, 10), url, contrat: affil ?? '', grade: affil };
}
/** Postes cités dans la page Carrières de la CEDEAO : adresse, titre et date de clôture lue dans le même bloc. */
export function postesCedeao(html) {
  const vus = new Map(), blocs = html.split(/<a (?=[^>]*href="https?:\/\/www\.ecowas\.int\/jobs\/[^"?]+)/).slice(1);
  for (const b of blocs) {
    const url = b.match(/href="([^"?]+)/)[1], ref = url.split('/jobs/')[1].replace(/\/$/, ''), titre = texte(b.match(/>([\s\S]*?)<\/a>/)?.[1] ?? ''), fin = dateLimite(texte(`<a ${b}`), true), v = vus.get(ref);
    vus.set(ref, { ref, url, titre: v?.titre || (/^(read more|apply|view|details|learn more)/i.test(titre) ? '' : titre), fin: v?.fin ?? fin });
  }
  return [...vus.values()].map((p) => ({ ...p, titre: p.titre || p.ref.replace(/-\d+$/, '').replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()) }));
}
