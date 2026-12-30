// Lit une annonce (texte libre, anglais ou français) et en tire des faits : date limite, grade, éligibilité, langue, expérience, métier.
// Règle : dans le doute, renvoyer null. Le site affiche alors « à vérifier » plutôt qu'une information fausse.
import { PAR_ISO, paysDans, simple } from './pays.mjs';

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: ', ', hellip: '…', bull: '•', oelig: 'œ', OElig: 'Œ', euro: '€' };
// Entités latines, dans l'ordre des codes 160 à 255.
'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml'
  .split(' ').forEach((n, i) => { ENT[n] = n === 'nbsp' ? ' ' : n === 'shy' ? '' : String.fromCharCode(160 + i); });
const entites = (t) => t.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (tout, e) => {
  if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' '; }
  return ENT[e] ?? tout;
});
/** HTML vers texte, un bloc par ligne. */
export function texte(html) {
  let t = String(html ?? '');
  if (!/<\w/.test(t) && /&lt;\w/.test(t)) t = entites(t);
  t = t.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<(br|\/p|\/li|\/h\d|\/div|\/tr|\/ul|\/ol)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ');
  return entites(entites(t)).replace(/[\u00a0\t\r ]+/g, ' ').replace(/ *\n\s*/g, '\n').trim();
}

const MOIS = { jan: 1, fev: 2, feb: 2, mar: 3, avr: 4, apr: 4, mai: 5, may: 5, juin: 6, jun: 6, juil: 7, jul: 7, aou: 8, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const iso = (a, m, j) => (m >= 1 && m <= 12 && j >= 1 && j <= 31 ? `${a}-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}` : null);
/** Première date du texte. « 2/10/2027 » est ambigu (2 octobre ou 10 février) : renvoie null, sauf si le site écrit toujours le jour d'abord (`jm`). */
export function date(t, jm = false) {
  const s = simple(t);
  let m;
  if ((m = s.match(/\b(\d{4})-(\d{2})-(\d{2})/))) return iso(m[1], +m[2], +m[3]);
  const mois = '(jan|fev|feb|mar|avr|apr|mai|may|juin|jun|juil|jul|aou|aug|sep|oct|nov|dec)[a-z]*\\.?';
  const a = s.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th|er)?[\\s-]+(?:of )?${mois},?[\\s-]+(\\d{4})`));
  const b = s.match(new RegExp(`\\b${mois}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})`));
  if (a && (!b || a.index <= b.index)) return iso(a[3], MOIS[a[2]], +a[1]);
  if (b) return iso(b[3], MOIS[b[1]], +b[2]);
  if ((m = s.match(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/))) {
    const [x, y] = [+m[1], +m[2]];
    if (x > 12 || jm) return iso(m[3], y, x);
    if (y > 12) return iso(m[3], x, y);
  }
  return null;
}
export function dateLimite(t, jm = false) {
  for (const m of t.matchAll(/(?:application deadline|deadline for applications?|closing (?:date|at)|final date for application|deadline pour postuler|\bend date|apply (?:by|before)|date limite|date de cl[oô]ture|cl[oô]ture des candidatures|postuler avant)([\s\S]{0,90})/gi)) {
    const d = date(m[1], jm);
    if (d) return d;
  }
  return null;
}
/** Instant UTC vers jour civil, sans jamais annoncer un jour de trop (une clôture à minuit à New York tombe le lendemain en UTC). */
export const jourUTC = (v) => (v ? new Date(Date.parse(v) - 6 * 36e5).toISOString().slice(0, 10) : null);

export function grade(t) {
  const m = t.match(/\b(?:(P)-?\s?([1-7])|(D)-([12])|(NO)-?\s?([A-E1-5])|(GS?|G)-\s?([1-7])|(IPSA|NPSA|IICA|LICA)\s?-?\s?(\d{1,2})|(SB)-?\s?([1-5])|(TA)-?(P|G|NO)[A-Z]?)\b/);
  if (!m) return null;
  const p = m.slice(1).filter(Boolean);
  if (p[0] === 'TA') return null;
  return `${p[0] === 'GS' ? 'G' : p[0]}-${p[1]}`;
}
export function type(titre, contrat = '') {
  const s = simple(`${titre} ${contrat}`);
  if (/\b(interns?|internship|stagiaires?|stages?|volunteers?|volontaires?|unv|fellow(ship)?|trainee)\b/.test(s)) return 'stage';
  if (/\b(consultan(ts?|cy|cies|te|ce)|individual contractor|lta|roster|prestataire)\b/.test(s)) return 'consultance';
  return 'emploi';
}

/** Qui peut postuler. k : tous | intl | seul | sauf | ua. `res` : les résidents aussi. */
export function eligibilite({ titre = '', corps = '', grade: g = '', pays = [] }) {
  const T = `${titre}\n${corps}`;
  let m = T.match(/only open to (?:citizens|nationals)(?: or permanent residents)? of ([^.\n]{3,160}?)(?:\.|\n|application deadline|please note|$)/i);
  if (m) { const p = paysDans(m[1]); if (p.length) return { k: 'seul', pays: p, res: /permanent residents/i.test(m[0]) }; }
  m = T.match(/open(?:ed)? to (?:all )?([A-Z]\w+) (?:[Cc]itizens|[Nn]ationals)[^.\n]{0,60}/);
  if (m && pays.length === 1 && !/^(All|International|Foreign|Non)$/i.test(m[1])) return { k: 'seul', pays, res: /resident/i.test(m[0]) };
  if (/one acre fund can support a work permit/i.test(T)) return { k: 'tous' };
  if (pays.length && /\bnationals?\s*(?:only|\/)|for [A-Z]\w+ nationals|(?:only|exclusively) (?:for|open to)[^.\n]{0,40}nationals|r[ée]serv[ée]e?s? aux (?:ressortissants|nationaux|candidats? nationa)|nationalit[ée][^.\n]{0,30}obligatoire/i.test(titre)) return { k: 'seul', pays };
  if (/^(NO|NPSA|LICA|G|SB)-/.test(g) || /\bnational (officer|consultant|project officer)\b|consultant(?:\(e\)|e)? national/i.test(titre)) return pays.length ? { k: 'seul', pays, res: !/^NO-/.test(g), regle: 1 } : null;
  // Enabel : « Nationalité : Congolaise ». La nationalité demandée est celle du pays du poste.
  if (pays.length === 1 && /(?:^|\n)[^\w\n]*[Nn]ationalité\s*:\s*\p{Lu}/u.test(corps) && !/nationalité\s*:\s*(?:toutes|tous|indiff)/i.test(corps)) return { k: 'seul', pays };
  if (/open to (?:applicants|candidates) of all nationalities|all nationalities/i.test(corps)) return { k: 'tous' };
  if (/^(P|D|IPSA|IICA)-/.test(g)) return { k: 'intl' };
  if (/must (?:already )?have the right to work in the country/i.test(corps)) return { k: 'note', n: 'Il faut déjà avoir le droit de travailler dans le pays du poste.' };
  return null;
}

/** Recrutement national (`nat`), international (`int`) ou ouvert à plusieurs pays d'une région (`reg`). `null` si l'annonce ne le dit pas clairement. */
export function portee({ titre = '', corps = '', contrat = '', grade: g = '', e = null, pays = [] }) {
  const s = simple(titre), c = simple(`${corps}\n${contrat}`), qui = '(?:consultan\\w*|expert\\w*|assistant technique|conseiller\\w*|volontaire\\w*|volunteer\\w*|unv)', lien = '(?:[\\s/.·()-]|\\be\\b|expert\\w*|cabinet|perlees?|senior|technique|court terme)*';
  if (/\binternational\w*\s*(?:\/|et|and|ou|or|&)\s*national|\bnational\w*\s*(?:\/|et|and|ou|or|&)\s*international/.test(s)) return null;
  const tInt = new RegExp(`\\binternational\\w*\\b.*\\b(?:${qui}|adviser|advisor)|\\b${qui}${lien}\\binternational`).test(s), tNat = new RegExp(`\\b(?:national|local) (?:un )?(?:${qui}|program(?:me)? officer|project officer|officer)|\\b${qui}${lien}\\bnational(?:e|\\(e\\))?(?![\\w])`).test(s);
  if (tInt || tNat) return tInt && tNat ? null : tInt ? 'int' : 'nat';
  if (/^(NO|NPSA|LICA|G|SB)-/.test(g)) return 'nat';
  if (/^(P|D|IPSA|IICA)-/.test(g)) return 'int';
  if (e?.k === 'ua' || (e?.k === 'seul' && e.pays.length > 1 && !e.regle)) return 'reg';
  if (e?.k === 'seul') return 'nat';
  const cInt = /type of role:\s*(?:international|mobile)|(?:prime|indemnite) d.expatriation|expatriation allowance|statut (?:d.)?expatri|contrat (?:d.)?expatri|internationally recruited/.test(c), cNat = /type of role:\s*national|(?:^|\n)\W*national staff\W*(?:\n|$)|recrutement local\b|contrat (?:local|de droit local)\b|poste (?:a statut )?national\b/.test(c);
  if (cInt || cNat) return cInt && cNat ? null : cInt ? 'int' : 'nat';
  return ['intl', 'tous', 'sauf'].includes(e?.k) ? 'int' : null;
}

const LANGUES = [['fr', /\bfrench\b|\bfrancais\b/], ['en', /\benglish\b|\banglais\b/], ['pt', /\bportuguese\b|\bportugais\b/], ['ar', /\barabic\b|\barabe\b/], ['es', /\bspanish\b|\bespagnol\b/], ['sw', /\bswahili\b|\bkiswahili\b/], ['am', /\bamharic\b|\bamharique\b/], ['rw', /\bkinyarwanda\b/], ['so', /\bsomali\b/], ['ti', /\btigri[gn]+[iy]a\b|\btigrigna\b/], ['om', /\boromo\b|\boromiffa\b/], ['rn', /\bkirundi\b/], ['ha', /\bhausa\b|\bhaoussa\b/], ['ln', /\blingala\b/]];
const EXIGE = /requir|mandatory|essential|fluen|proficien|must|maitrise|couram|courant|exig|obligatoire|indispensable|excellent|working knowledge|necessaire|strong (command|written)/;
const ATOUT = /asset|advantage|desirabl|preferr|\bplus\b|atout|avantage|souhait|apprecie|nice to have|bonus/;
export function langues(corps) {
  const res = new Set();
  for (const phrase of simple(corps).replace(/[\u200b\ufeff]/g, '').split(/\n|;|•|\.(?=\s)/)) {
    // « … et une autre langue de l'ONU (arabe, français…) » : la liste qui suit n'est pas une exigence.
    if (/official languages (are|of)/.test(phrase)) continue;
    const brut = phrase.replace(/\b(one additional|an additional|another|one of|any other|a second|une autre|une deuxieme|l'une des)\b.*$/, '');
    if (brut.length > 500 || !LANGUES.some(([, r]) => r.test(brut)) || !EXIGE.test(brut)) continue;
    // « English or French » : l'une des deux suffit, donc rien de certain à annoncer.
    if (/(english|french|anglais|francais)\s*(or|ou|and\/or|et\/ou|\/)\s*(english|french|anglais|francais)/.test(brut)) return null;
    const cite = (c) => LANGUES.some(([, r]) => r.test(c));
    for (const [i, c, tous] of [brut].flatMap((b) => b.split(/,|\band (?=\w+ (?:is|are|would|as|an?)\b)|\bet (?=\w+ (?:est|serait|un)\b)|\bwhile\b|\bbut\b|\(/).map((c, i, t) => [i, c, t]))) {
      // « l'anglais, ce sera un avantage » : l'atout est annoncé juste après la virgule.
      if (ATOUT.test(c) || (ATOUT.test(tous[i + 1] ?? '') && !cite(tous[i + 1]))) continue;
      for (const [k, r] of LANGUES) if (r.test(c)) res.add(k);
    }
  }
  return res.size && res.size <= 4 ? [...res] : null;
}

const CHIFFRES = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, un: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, sept: 7, huit: 8, neuf: 9, dix: 10 };
/** Nombre d'années demandées, lu seulement si « expérience » se trouve tout près. */
export function experience(corps) {
  const s = simple(corps);
  for (const m of s.matchAll(/(?<![\d-])(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|deux|trois|quatre|cinq|sept|huit|neuf|dix)\s*(?:\(\s*(\d{1,2})\s*\))?\s*\+?\s*(?:(?:-|–|to|a)\s*\d{1,2}\s*\+?\s*)?(?:years?|yrs|ans|annees)\b/g)) {
    if (/addition|supplementaire|in lieu|en lieu et place/.test(s.slice(Math.max(0, m.index - 30), m.index + m[0].length + 25))) continue;
    const autour = s.slice(Math.max(0, m.index - 70), m.index + m[0].length + 90);
    if (!/experience/.test(autour) || /anniversar|for (more|over) than|(nous avons|we have|fort de|with) (plus de |over |more than )?\d+|plus de \d+ ans d'experience|more than \d+ years.{0,20}(we|has)|age/.test(autour.replace(/manag\w*|engag\w*|languag\w*|agenc\w*|coverage/g, ''))) continue;
    const n = +(m[2] ?? CHIFFRES[m[1]] ?? m[1]);
    if (n >= 1 && n <= 15) return n;
  }
  return null;
}

const M = [
  [4, /health|sante|radiolog|child survival|medic|nutrition|nurse|infirmi|midwi|sage-?femme|vaccin|immuni|epidemi|\bhiv\b|\bvih\b|malaria|pharma|doctor|hygien|family planning|gynec|laborat|clinic|physician|dispensar/],
  [5, /educat|\bformation|enseign|teacher|school|scolaire|early childhood|curriculum|learning (specialist|coordinator)/],
  [6, /protection(?! of assets)|human rights|droits|gender|genre|gbv|vbg|safeguard|sauvegarde|psea|migrant|refugee|refugie|legal aid|counter.?traffick|registration|resettlement|durable solution|disabilit|inclusion|adolescent/],
  [7, /humanitar|emergenc|urgence|cluster|cccm|camp |shelter|disaster|\bdrr\b|peacebuild|security (officer|associate|adviser|advisor)|cash (assistance|based|and voucher)|displacement|dtm\b|mine action/],
  [8, /\bwash\b|water|\beau\b|sanitation|climate|climat|environ+ement|halieut|\bpeche|dechets|agri|agro|livestock|food security|securite alimentaire|livelihood|moyens de subsistance|energy|energie|biodivers|forest|soil|tree|conservation|farm|seed|pest/],
  [1, /monitor|evaluat|suivi|\bm&e\b|\bmeal\b|\bmel\b|data|donnees|statisti|research|recherche|information management|\bgis\b|survey|enumerat|economist|analytics|knowledge manage/],
  [9, /financ|budget|account|comptab|treasur|tresor|audit|payroll|investissement|grants? (manag|officer|associate|and)|tax\b|invoice|resources? management/],
  [11, /human resource|ressources humaines|\brh\b|\bhr\b|recruit|talent|recrutement|recursos humanos|people |staff (welfare|development)|learning and development|training (officer|coordinator|associate)/],
  [12, /communicat(?!ions? technolog)|media|\bfilm|editor|content|photo|video|social and behavio|\bsbc\b|c4d|journalis|designer|graphi|translat|interpret|public information|external relations/],
  [13, /\bict\b|communications? technolog|\bit\b|informati(on tech|que)|software|developer|engineer.*(ai|automation|data)|\bai\b|digital|system(s)? admin|network|cyber/],
  [3, /governance|gouvernance|complian|conformit|risk|risque|legal|jurid|law |rule of law|election|elector|parliament|justice|anti-?corruption|policy|politi|ethic|integrity|investigat|fraud/],
  [2, /partner|partenar|fundrais|resource mobili|mobilisation de ress|donor|bailleur|philanthrop|advoca|plaidoyer|government relations|liaison|private sector/],
  [10, /logist|marches? publics?|archiv|maintenance|air ?ops|aviation|procure|achat|passation|compras|supply|approvision|fleet|driver|chauffeur|warehouse|magasin|admin|operations|operator|facilit|travel|assistant|secretar|receptionist|cleaner|cuisi|entretien|construction|infrastruct|engineer|ingenieur|genie civil|securi|contract|pipeline|building|office manager|support service|asset/],
  [0, /program|communautaire|projet|project|coordinat|country (director|representative)|representative|chief of|head of|field (officer|office|associate|operations)|campo|terrai|implementation|deputy|mission|expansion|innovation|economi|developpement|development/],
];
/** Un ou deux métiers, le premier étant le principal. Le titre décide ; `appoint` sert seulement si le titre ne dit rien. */
export function metiers(titre, appoint = '') {
  for (const t of [simple(titre), simple(appoint)]) {
    const r = M.filter(([, re]) => re.test(t)).map(([i]) => i);
    if (r.length) return r.slice(0, 2);
  }
  return [14];
}

const DEBUTS = /(?:^|\n)[^\w\n]*(?:about the role|the role|(?:position|role|job) (?:overview|summary)|overview of the (?:role|position)|what you.ll do|your role|(?:scope|purpose) of (?:the )?(?:role|position)|role purpose|missions?(?= ?:?\n)|responsabilités du poste|key responsibilities|how can you make a difference\??|purpose of the (?:post|position|assignment|job)|(?:position|job|core) purpose|purpose of consultancy|organizational context and scope|scope of work|objectives? of the (?:assignment|consultancy)|duties and responsibilities|responsibilities|vos missions?|missions? principales?|objectif du poste|description de la mission|context|general background|introduction)\s*:?\s*\n?/gi;
const RECLAME = /@|https?:|^nature de l.engagement|^justifier d|^sous l.autorité|^level \d|keep children safe|has an exciting opportunity|core, shared expectations|understanding and complying|^title:|^reports to|largest nonprofit fighting|^by 20\d\d|africa has the world|across nine countries|seront les suivantes|^tier [0-3]|^ip staff|what if the most effective|^working closely with governmental|travaille dans plus de 190|we leverage iterative|engagement pris de préserver|engagement de préserver|commitment to (retain|preserv)|vous souhaitez intégrer|^un women, grounded|^onu femmes œuvre|^unfpa –|est le pays partenaire|^enabel est|notre mission est|nous avons plus de|^luxdev, l|plan international is|^under article 4|^since 1863|red cross \(icrc\) works|^in collaboration with our red cross|^we engage with auth|^we have no tol|^enabel fournit|^avec nos partenaires|^nos équipes rassemblent|agit depuis plus de|^créée en tant|^le siège de l.union|^l.union africaine entend|^expertise france est|^sous la double tutelle|^agence publique|^application deadline|^le groupe afd|^transparency and accountability|as follows|unicef works in|established in 1951|never stop|for every child|unicef is a place|we welcome everyone|equal opportunit|diversity|inclusi|competitive|benefits package|undp does not|background information|re-?advertise|previously applied|tiered|tolerance|vacancy archive|citizens in |our website|founded in|for more than|we envision|médecins du monde (est|is)|nous soignons|nous témoignons|has a strong global|hiring on a rolling/i;
/** Court extrait (jamais l'annonce entière) : la première phrase utile sur la mission. */
export function extrait(corps, secours = '', max = 340) {
  const zones = [];
  for (const m of corps.matchAll(DEBUTS)) zones.push(corps.slice(m.index + m[0].length, m.index + m[0].length + 1600));
  for (const z of [...zones, secours, corps.slice(0, 6000)]) {
    const ph = z.replace(/\n+/g, ' \n ').split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý])|\n/).map((p) => p.replace(/\s+/g, ' ').replace(/^[^\p{L}\d«"(]+/u, '').trim());
    let out = '';
    for (const p of ph) {
      if (p.length < 60 || !/^[A-ZÀ-Ý«"]/.test(p) || RECLAME.test(p)) { if (out) break; continue; }
      if (out && out.length + p.length > max) break;
      out += (out ? ' ' : '') + p;
      if (out.length > max * 0.6) break;
    }
    if (out) return out.length > max ? `${out.slice(0, max).replace(/\s+\S*$/, '')}…` : out;
  }
  return '';
}
export const langueDe = (t) => ((simple(t).match(/\b(le|la|les|des|du|et|pour|dans|est|une|aux|sur)\b/g) ?? []).length > (simple(t).match(/\b(the|and|of|to|for|in|is|will|with|on)\b/g) ?? []).length ? 'fr' : 'en');

/** Annonce réservée au personnel de l'organisation. Au PNUD, seul le « Tier 3 » accueille les candidats externes. */
export function interne(titre) {
  const s = simple(titre);
  if (/extern/.test(s)) return false;
  return /internal (candidates|applicants|staff)? ?only|candidats? internes? (uniquement|seulement)|affected .{0,20}staff only/.test(s)
    || (/\b(tiers?|niveaux?)\s*\d/.test(s) && !/\b(tiers?|niveaux?)[^\])]*3/.test(s));
}

const HORS_TITRE = /affiliat|\bcontract(or)?\b|duty station|area (of )?coverage|office.?based|on.?site|nouvelle annonce|local post|nationals of|required \d|^\d+ (positions?|postes?)$/i;
/** Titre sans ce que la fiche dit déjà ailleurs : lieu, type de contrat, nombre de postes. « Enumerator (Data Unit) (Affiliated Contract) (Mekele with area coverage of Tigray) » devient « Enumerator (Data Unit) ». */
export function titreCourt(o) {
  const lieux = [o.v, ...o.p.flatMap((p) => [PAR_ISO[p].nom, ...PAR_ISO[p].noms, ...PAR_ISO[p].villes])].filter(Boolean).map((n) => simple(n).replace(/[^a-z0-9]+/g, ' ').trim()).sort((a, b) => b.length - a.length);
  const lieuSeul = (t) => {
    let r = ` ${simple(t).replace(/[^a-z0-9]+/g, ' ').trim()} `;
    if (!r.trim()) return false;
    for (const l of lieux) r = r.replaceAll(` ${l} `, '  ');
    return !r.replace(/\b(and|et|the|office|city|a|in|au|en)\b/g, '').trim();
  };
  const inutile = (t) => HORS_TITRE.test(t.trim()) || (lieuSeul(t) && !(/^[A-Z]{3}$/.test(t.trim()) && !paysDans(t).some((p) => PAR_ISO[p].noms.includes(simple(t.trim())))));
  let t = o.t.replace(/^SV?N-[\w-]+\s+/, '').replace(/\s*\(H\/F\)?\s*$/, '').replace(/\s+_\s+/g, ' – ');
  if (/onu femmes/i.test(o.o)) t = t.replace(/^UN Women[,:]?\s+/i, '');
  t = t.replace(/\s*\(([^()]*)\)/g, (tout, g) => (inutile(g) ? '' : tout));
  for (let pays = false; ;) {
    t = t.replace(/[\s.,–-]+$/, '');
    const m = t.match(/^(.{4,}?)(\s*,\s*|\s+[-–]\s*|\s*[-–]\s+|(?<=\))-|-(?=(?:Affiliated|Required)\b))((?:(?!\s*,\s*|\s+[-–]\s*|\s*[-–]\s+|\)-|-(?:Affiliated|Required)\b).)+)$/);
    if (m && inutile(m[3])) { pays = paysDans(m[3]).length > 0 && lieuSeul(m[3]); t = m[1]; continue; }
    // « Finance Associate Dar es Salaam, Tanzania » : le pays vient d'être retiré, la ville collée au titre part aussi.
    const ville = lieux.find((l) => (pays && simple(t).endsWith(` ${l}`)) || simple(t).endsWith(`-${l}`));
    if (ville) { t = t.slice(0, -ville.length); pays = false; continue; }
    break;
  }
  if ((t.match(/\(/g) ?? []).length > (t.match(/\)/g) ?? []).length) t = t.replace(/\s*\([^)]*$/, '');
  return t.length >= 4 ? t : o.t;
}
