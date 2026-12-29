// Les 54 pays d'Afrique : code ISO, nom français, région, puis noms et villes reconnus dans les annonces.
const T = `DZ|Algérie|N|algeria,algerie|alger,algiers
AO|Angola|A|angola|luanda
BJ|Bénin|O|benin|cotonou,porto-novo,parakou
BW|Botswana|A|botswana|gaborone
BF|Burkina Faso|O|burkina faso,burkina|ouagadougou,bobo-dioulasso,dori,kaya,fada
BI|Burundi|E|burundi|bujumbura,gitega,muramvya,ruyigi,makamba
CV|Cap-Vert|O|cape verde,cabo verde,cap-vert|praia
CM|Cameroun|C|cameroon,cameroun|yaounde,douala,maroua,bertoua,buea
CF|Centrafrique|C|central african republic,republique centrafricaine,centrafrique|bangui,bambari,bria,kabo,batangafo
KM|Comores|E|comoros,comores|moroni
CG|Congo|C|republic of the congo,republic of congo,congo republic,congo (brazzaville),congo brazzaville,congo|brazzaville,pointe-noire,betou
CD|RD Congo|C|democratic republic of the congo,democratic republic of congo,congo the democratic republic of the,dr of the congo,dr congo,drc,rdc,rd congo,republique democratique du congo|kinshasa,goma,kolwezi,gemena,mbujimayi,mbuji-mayi,kananga,kindu,kisangani,isiro,uvira,tshikapa,matadi,mbandaka,kikwit,lisala,bukavu,lubumbashi,kalemie,bunia,beni,lukula,kongo central
CI|Côte d'Ivoire|O|cote d'ivoire,cote d ivoire,ivory coast|abidjan,bouake,yamoussoukro
DJ|Djibouti|E|djibouti|
EG|Égypte|N|egypt,egypte|cairo,le caire
ER|Érythrée|E|eritrea,erythree|asmara
SZ|Eswatini|A|eswatini,swaziland|mbabane
ET|Éthiopie|E|ethiopia,ethiopie|addis ababa,addis abeba,addis-abeba,jijiga,gambella,assosa,bahir dar,jimma,mekelle
GA|Gabon|C|gabon|libreville
GM|Gambie|O|gambia,gambie,the gambia|banjul
GH|Ghana|O|ghana|accra,tamale
GN|Guinée|O|guinea conakry,guinea,guinee|conakry
GW|Guinée-Bissau|O|guinea-bissau,guinea bissau,guinee-bissau|bissau
GQ|Guinée équatoriale|C|equatorial guinea,guinee equatoriale|malabo
KE|Kenya|E|kenya|nairobi,kakuma,dadaab,kisumu,kakamega,mombasa
LS|Lesotho|A|lesotho|maseru
LR|Liberia|O|liberia|monrovia
LY|Libye|N|libya,libye|tripoli,benghazi
MG|Madagascar|E|madagascar|antananarivo
MW|Malawi|A|malawi|lilongwe,blantyre
ML|Mali|O|mali|bamako,gao,mopti,tombouctou,timbuktu
MA|Maroc|N|morocco,maroc|rabat,casablanca
MU|Maurice|E|mauritius,ile maurice|port louis
MR|Mauritanie|O|mauritania,mauritanie|nouakchott,bassikounou
MZ|Mozambique|A|mozambique|maputo,pemba,nampula
NA|Namibie|A|namibia,namibie|windhoek
NE|Niger|O|niger|niamey,diffa,maradi,tahoua,agadez,zinder
NG|Nigeria|O|nigeria|abuja,lagos,maiduguri,kano,sokoto,minna,enugu,port harcourt,yola,damaturu
UG|Ouganda|E|uganda,ouganda|kampala,jinja,mubende,yumbe
RW|Rwanda|E|rwanda|kigali,rubengera
ST|Sao Tomé-et-Principe|C|sao tome and principe,sao tome|
SN|Sénégal|O|senegal|dakar,ziguinchor,tambacounda
SC|Seychelles|E|seychelles|
SL|Sierra Leone|O|sierra leone|freetown
SO|Somalie|E|somalia,somalie|mogadishu,mogadiscio,garowe,hargeisa,baidoa,kismayo,dollow
SD|Soudan|E|sudan,soudan|khartoum,port sudan,kassala,al junaynah,gedaref,el fasher
SS|Soudan du Sud|E|south sudan,soudan du sud|juba,malakal,bentiu,bor
ZA|Afrique du Sud|A|south africa,afrique du sud|johannesburg,pretoria,cape town,centurion
TZ|Tanzanie|E|tanzania,tanzanie,united republic of tanzania|dar es salaam,dodoma,mwanza,kigoma,arusha,zanzibar
TD|Tchad|C|chad,tchad|n'djamena,n djamena,ndjamena,abeche,adre,farchana,bol
TG|Togo|O|togo|lome,dapaong
TN|Tunisie|N|tunisia,tunisie|tunis
ZM|Zambie|A|zambia,zambie|lusaka,kabwe
ZW|Zimbabwe|A|zimbabwe|harare`;
export const PAYS = T.split('\n').map((l) => {
  const [iso, nom, region, noms, villes] = l.split('|');
  return { iso, nom, region, noms: noms.split(','), villes: villes.split(',').filter(Boolean) };
});
export const PAR_ISO = Object.fromEntries(PAYS.map((p) => [p.iso, p]));
export const REGIONS = { N: 'Afrique du Nord', O: "Afrique de l'Ouest", C: 'Afrique centrale', E: "Afrique de l'Est", A: 'Afrique australe' };

export const simple = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`´]/g, "'").toLowerCase();

const echappe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const motif = (n) => echappe(n).replace(/[\s'-]+/g, "[\\s',_-]+");
// Les noms longs passent en premier : « South Sudan » avant « Sudan », « Guinea-Bissau » avant « Guinea ».
const liste = (cle) => PAYS.flatMap((p) => p[cle].map((n) => ({ n, iso: p.iso }))).sort((a, b) => b.n.length - a.n.length)
  .map((x) => ({ ...x, re: new RegExp(`(?<![a-z])${motif(x.n)}(?![a-z])`, 'g') }));
const NOMS = liste('noms');
const VILLES = liste('villes');
const HORS = /papua[\s-]+new[\s-]+guinea|new[\s-]+guinea|guinea[\s-]+pig/g;

function chercher(t, table) {
  const vus = [];
  for (const { iso, re } of table) t = t.replace(re, () => { if (!vus.includes(iso)) vus.push(iso); return ' # '; });
  return vus;
}
/** Codes ISO des pays africains cités dans un texte de lieu. Les villes ne servent que si aucun pays n'est nommé. */
export function paysDans(texte) {
  const t = simple(texte).replace(HORS, ' # ');
  let noms = chercher(t, NOMS);
  // « Bas-Congo », « Kongo Central » : un « Congo » isolé à côté de la RDC ne désigne pas Brazzaville.
  if (noms.includes('CD') && noms.includes('CG') && !/brazzaville|(?<!democratic )republic of (the )?congo/.test(t.replace(/[-_]+/g, ' '))) noms = noms.filter((i) => i !== 'CG');
  return noms.length ? noms : chercher(t, VILLES);
}
