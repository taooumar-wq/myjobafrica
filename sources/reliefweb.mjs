// ReliefWeb (OCHA) : interface publique prévue pour les programmes. Elle demande un identifiant approuvé (« appname »), gardé hors du dépôt
// dans la variable RELIEFWEB_APPNAME. Elle donne l'employeur, le pays, la ville et la date limite sans avoir à les deviner.
// Les conditions de ReliefWeb limitent la reprise des textes : on publie des faits et le lien (`faits: true`), jamais un extrait.
import { lire } from '../lib/reseau.mjs';
import { paysDans, simple } from '../lib/pays.mjs';
import { texte } from '../lib/lecture.mjs';

const ISO3 = Object.fromEntries('dza:DZ ago:AO ben:BJ bwa:BW bfa:BF bdi:BI cpv:CV cmr:CM caf:CF com:KM cog:CG cod:CD civ:CI dji:DJ egy:EG eri:ER swz:SZ eth:ET gab:GA gmb:GM gha:GH gin:GN gnb:GW gnq:GQ ken:KE lso:LS lbr:LR lby:LY mdg:MG mwi:MW mli:ML mar:MA mus:MU mrt:MR moz:MZ nam:NA ner:NE nga:NG uga:UG rwa:RW stp:ST sen:SN syc:SC sle:SL som:SO sdn:SD ssd:SS zaf:ZA tza:TZ tcd:TD tgo:TG tun:TN zmb:ZM zwe:ZW'.split(' ').map((c) => c.split(':')));
const CHAMPS = ['title', 'body-html', 'url_alias', 'country.iso3', 'city.name', 'source.name', 'source.shortname', 'source.type.name', 'date.created', 'date.closing', 'type.name', 'career_categories.name', 'experience.name'];
const PAGE = 1000, MAX = 5000; // 1 000 annonces au plus par appel

/** Employeurs déjà lus sur leur propre portail : leur annonce d'origine est préférée. */
const DEJA = new Set(['unicef', 'iom', 'undp', 'unfpa', 'un women', 'unesco', 'ilo', 'au', 'african union', 'icrc', 'enabel', 'luxdev', 'plan international', 'expertise france', 'save the children', 'one acre fund', 'givedirectly', 'educate!', 'mdm', 'medecins du monde', 'bceao', 'uemoa', 'boad', 'ecowas']);
const NOMS = { unhcr: 'HCR', wfp: 'PAM', who: 'OMS', ocha: 'OCHA', ohchr: 'HCDH', unep: 'PNUE', 'un-habitat': 'ONU-Habitat', acted: 'ACTED', afdb: 'Banque africaine de développement', 'world bank': 'Banque mondiale', msf: 'Médecins Sans Frontières' };
const ONU = /^(un|unhcr|wfp|who|fao|ocha|ohchr|unep|un-habitat|unops|unaids|unodc|unido|ifad|unv|undss|undrr|unmas|uncdf|unctad|uneca|itc|unhas|un \w+)$/, REGION = /^(afdb|igad|sadc|eac|cemac|auda-nepad|africa cdc|cilss|comesa)$/;
const ANNEES = { '0-2 years': null, '3-4 years': 3, '5-9 years': 5, '10+ years': 10 };

export function adresseReliefweb(identifiant, debut = 0) {
  const p = new URLSearchParams({ appname: identifiant, preset: 'latest', limit: PAGE, offset: debut, 'filter[field]': 'country.iso3', 'filter[operator]': 'OR' });
  for (const c of Object.keys(ISO3)) p.append('filter[value][]', c.toUpperCase());
  for (const c of CHAMPS) p.append('fields[include][]', c);
  return `https://api.reliefweb.int/v2/jobs?${p}`;
}
/** Une réponse de l'interface vers une annonce brute, ou `null` si l'employeur est lu ailleurs ou si l'annonce est incomplète. */
export function annonceReliefweb({ id, fields: f = {} }) {
  const org = [f.source ?? []].flat(), pays = [...new Set([f.country ?? []].flat().map((c) => ISO3[String(c.iso3).toLowerCase()]).filter(Boolean))];
  const cles = org.flatMap((o) => [simple(o.shortname), simple(o.name)]).filter(Boolean);
  if (!org.length || !pays.length || !/^https:\/\/reliefweb\.int\//.test(f.url_alias ?? '') || cles.some((c) => DEJA.has(c))) return null;
  const [o] = org, sigle = simple(o.shortname), nature = simple([o.type ?? []].flat()[0]?.name), villes = [f.city ?? []].flat().map((v) => v.name).filter(Boolean);
  // « Tchad : Volontaire Finance Pays » : le pays est déjà affiché à part.
  const titre = texte(f.title).replace(/^([^:]{3,45}?)\s*:\s*(?=\S.{3})/, (tout, debut) => (paysDans(debut).length && debut.split(/\s+/).length <= 5 && !/officer|manager|consult|charg|responsable|coordinat/i.test(debut) ? '' : tout));
  return {
    ref: String(id), titre, pays, lieu: villes.length === 1 ? villes[0] : '', corps: texte(f['body-html']), url: f.url_alias, relais: 'ReliefWeb', faits: true,
    org: NOMS[sigle] ?? (o.name.length <= 45 ? o.name : o.shortname || o.name), famille: ONU.test(sigle) ? 'onu' : REGION.test(sigle) ? 'reg' : /non-governmental/.test(nature) ? 'ong' : 'int',
    fin: f.date?.closing?.slice(0, 10) ?? null, pub: f.date?.created?.slice(0, 10) ?? null, contrat: [f.type ?? []].flat()[0]?.name ?? '',
    x: ANNEES[[f.experience ?? []].flat()[0]?.name] ?? null, appoint: [f.career_categories ?? []].flat().map((c) => c.name).join(' '),
  };
}
export async function reliefweb(s) {
  const out = [];
  for (let d = 0; d < MAX; d += PAGE) {
    const r = await lire(adresseReliefweb(process.env[s.cle], d), { json: true, delai: 1500 });
    if (!Array.isArray(r.data)) throw new Error('réponse illisible');
    out.push(...r.data);
    if (r.data.length < PAGE || out.length >= r.totalCount) break;
  }
  return out.map(annonceReliefweb).filter(Boolean);
}
