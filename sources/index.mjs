// Un lecteur par système de recrutement. Chacun renvoie des annonces brutes : { ref, titre, lieu, pays?, corps, fin?, pub?, url, contrat?, grade?, org? }.
// `connus` contient les références lues récemment : leur fiche n'est pas relue, ce qui évite de charger les sites.
import { lire } from '../lib/reseau.mjs';
import { paysDans, PAR_ISO } from '../lib/pays.mjs';
import { texte, date, dateLimite, jourUTC } from '../lib/lecture.mjs';

const ld = (html) => { for (const m of html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)) try { const j = JSON.parse(m[1]); if (j['@type'] === 'JobPosting' || j.title) return j; } catch { /* bloc illisible */ } return null; };
const locs = (xml) => [...xml.matchAll(/<loc>\s*(.*?)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));

/** Valeur d'une fiche « Libellé : valeur », que la valeur soit sur la même ligne ou la suivante. */
const champ = (t, noms) => t.match(new RegExp(`(?:^|\\n)\\s*(?:${noms})\\s*:?\\s*\\n?\\s*:?\\s*\\n?\\s*([^\\n]{1,80})`, 'i'))?.[1].trim() ?? '';
const meta = (h, n) => texte(h.match(new RegExp(`(?:itemprop|property|name)="${n}"[^>]*content="([^"]*)"`))?.[1] ?? '');

export const LECTEURS = {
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
  async workday(s, connus) {
    const urls = locs(await lire(`https://${s.hote}/${s.site}/siteMap.xml`)).filter((u) => paysDans(decodeURIComponent(u.split('/job/')[1]?.split('/')[0] ?? '')).length);
    return suite(urls, (u) => u.split('_').pop(), connus, async (u, ref) => {
      const j = ld(await lire(u, { delai: 4000 }));
      if (!j) return null;
      const corps = texte(j.description).replace(/\s(?=(Deadline|Hardship|Family Type|Staff Member|Target Start|Terms of Reference|Standard Job|Organizational|Duties|Minimum Qual|Required|Education|Languages?\b|Relevant|\d\. [A-Z]))/g, '\n');
      const lieu = [j.jobLocation].flat()[0]?.address?.addressLocality ?? '';
      const affil = corps.match(/Affiliate Type\s+([\w -]{2,24}?)\s*\n/)?.[1];
      return { ref, titre: j.title, lieu, pays: paysDans(lieu), corps, fin: dateLimite(corps) ?? (s.finOuverte ? null : j.validThrough?.slice(0, 10) ?? null), pub: j.datePosted?.slice(0, 10), url: u, contrat: affil ?? '', grade: affil };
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
