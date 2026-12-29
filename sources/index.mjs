// Un lecteur par système de recrutement. Chacun renvoie des annonces brutes : { ref, titre, lieu, pays?, corps, fin?, pub?, url, contrat?, grade?, org? }.
// `connus` contient les références lues récemment : leur fiche n'est pas relue, ce qui évite de charger les sites.
import { lire } from '../lib/reseau.mjs';
import { paysDans, PAR_ISO } from '../lib/pays.mjs';
import { texte, date, dateLimite, jourUTC } from '../lib/lecture.mjs';

const ld = (html) => { for (const m of html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)) try { const j = JSON.parse(m[1]); if (j['@type'] === 'JobPosting' || j.title) return j; } catch { /* bloc illisible */ } return null; };
const locs = (xml) => [...xml.matchAll(/<loc>\s*(.*?)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));

export const LECTEURS = {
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
      return { ref, titre: d.Title, lieu: d.PrimaryLocation, pays: [...new Set(codes(r))], corps, secours: texte(d.ShortDescriptionStr), fin: jourUTC(d.ExternalPostedEndDate), pub: d.ExternalPostedStartDate?.slice(0, 10), url: `https://${s.hote}/hcmUI/CandidateExperience/en/sites/${s.site}/job/${ref}`, contrat: flex['Contract Type'] ?? d.RequisitionType ?? '', grade: flex.Grade, org: { UNCDF: 'FENU', UNV: 'Volontaires des Nations Unies' }[flex.Agency] };
    });
  },
};
/** Lit les fiches nouvelles ; renvoie { ref, connu: true } pour celles déjà lues. Une fiche en échec n'arrête pas les autres ;
 *  si le site demande de ralentir (429), on garde ce qui est lu et le reste attendra la prochaine collecte. */
async function suite(elements, refDe, connus, fiche) {
  const out = []; let echecs = 0, stop = false;
  for (const e of elements) {
    const ref = refDe(e);
    if (stop || connus.has(ref)) { out.push({ ref, connu: true }); continue; }
    try { const r = await fiche(e, ref); if (r) out.push(r); } catch (err) { out.push({ ref, connu: true }); if (err.status === 429 || ++echecs > 5) { stop = true; out.partiel = String(err.message); } }
  }
  return out;
}
