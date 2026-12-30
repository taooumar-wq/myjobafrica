import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../lib/lecture.mjs';
import { paysDans } from '../lib/pays.mjs';
import { titreNet, normaliser } from '../collecte.mjs';
import { brefWorkday, postesCedeao } from '../sources/index.mjs';
const eq = assert.deepEqual;

test('pays : les noms longs passent avant les courts', () => {
  eq(paysDans('Juba, South Sudan'), ['SS']); eq(paysDans('guinea-bissau-9284'), ['GW']); eq(paysDans('Port Moresby, Papua New Guinea'), []);
  eq(paysDans('kinshasa-dr-of-the-congo-wcar-democratic-republic-of-congo-bas-congo-congo-the-democratic-republic-of-the'), ['CD']);
  eq(paysDans('Brazzaville, Congo'), ['CG']); eq(paysDans('Abidjan, Côte d’Ivoire'), ['CI']); eq(paysDans('Nigeria or Niger'), ['NG', 'NE']); eq(paysDans('Chicago, Illinois'), []);
});
test('dates limites', () => {
  eq(L.dateLimite('Eligibility…\nApplication Deadline\n08 January 2027'), '2027-01-08');
  eq(L.dateLimite('Deadline for Applications January 4, 2027 Hardship'), '2027-01-04');
  eq(L.dateLimite('Application Deadline 30th November, 2026'), '2026-11-30');
  eq(L.dateLimite('Date limite de candidature : 1er février 2027'), '2027-02-01');
  eq(L.dateLimite('Application Deadline 2/10/2027'), null, 'date ambiguë');
  eq(L.dateLimite('Date limite de candidature\n10/01/2027 23:59', true), '2027-01-10');
  eq(L.dateLimite('Final date for application:\n05/02/2027', true), '2027-02-05');
  eq(L.dateLimite('Ability to meet deadlines. Founded 3 May 2020'), null);
  eq(L.jourUTC('2027-01-05T04:59:00+00:00'), '2027-01-04'); eq(L.jourUTC('2027-01-05T22:59:00+00:00'), '2027-01-05');
});
test('grades et type de contrat', () => {
  eq(L.grade('Education Manager (P-4), FT'), 'P-4'); eq(L.grade('Officer NOB'), 'NO-B'); eq(L.grade('Clerk GS-5'), 'G-5'); eq(L.grade('UNOPS IICA2'), 'IICA-2'); eq(L.grade('UG'), null); eq(L.grade('Programme Policy'), null);
  eq(L.type('Learning Intern'), 'stage'); eq(L.type('International Consultant'), 'consultance'); eq(L.type('Internal Control Officer'), 'emploi');
});
test('éligibilité', () => {
  eq(L.eligibilite({ corps: 'This role is only open to citizens or permanent residents of Rwanda, Kenya. Application', pays: ['KE'] }), { k: 'seul', pays: ['RW', 'KE'], res: true });
  eq(L.eligibilite({ corps: 'One Acre Fund can support a work permit for this role', pays: ['BI'] }), { k: 'tous' });
  eq(L.eligibilite({ grade: 'NO-B', pays: ['SN'] }), { k: 'seul', pays: ['SN'], res: false, regle: 1 });
  eq(L.eligibilite({ grade: 'P-3', pays: ['SN'] }), { k: 'intl' }); eq(L.eligibilite({ titre: 'Coordinator', pays: ['SN'] }), null);
});
test('langues : seules les langues exigées comptent', () => {
  eq(L.langues('Fluency in English is required. Knowledge of French is an asset.'), ['en']);
  eq(L.langues('Fluency in English and Arabic is required. Working knowledge of French is an advantage').sort(), ['ar', 'en']);
  eq(L.langues('All staff are required to be fluent in one of the official languages (English, French, Spanish).'), null);
  eq(L.langues('Required to be proficient in English and have at least a working knowledge of one additional UN Language (Arabic, French).'), ['en']);
  eq(L.langues('Fluency in English or French is required.'), null);
  eq(L.langues('Vous parlez français couramment.\nSi vous maîtrisez également l’anglais, ce sera un avantage'), ['fr']);
});
test('expérience', () => {
  eq(L.experience('an additional two years of relevant experience in lieu of a master. A minimum of 5 years (with Master’s degree) of professional experience'), 5);
  eq(L.experience('Un minimum de cinq (5) années avec le Master d’expérience professionnelle'), 5);
  eq(L.experience('For more than 20 years we have gained experience'), null); eq(L.experience('3-5+ years of experience'), 3);
});
test('annonces internes écartées', () => {
  assert(L.interne('Recruitment Associate [OPEN TO AFFECTED GSSC STAFF ONLY]')); assert(L.interne('Driver (Open to Tier 1 & 2 only)'));
  assert(!L.interne('G2 Driver (Open to Tier 3 candidates, including external)')); assert(!L.interne('Analyste [ouvert aux candidats internes & externes]')); assert(!L.interne('Internal Auditor'));
});
test('titres et texte', () => {
  eq(titreNet('Partnerships (Reporting) Specialist (P-3), TA (364 days), #140004, Kinshasa, DR of the Congo-WCAR'), 'Partnerships (Reporting) Specialist');
  eq(titreNet('Re-advertisement: Finance Officer (Fixed-Term)'), 'Finance Officer');
  eq(L.texte('&lt;p&gt;A &amp;amp; B&lt;/p&gt;&lt;script&gt;x&lt;/script&gt;'), 'A & B');
  eq(L.texte('expert&middot;e en march&eacute;s'), 'expert·e en marchés');
  eq(titreNet('Recrutement d’un(e) expert(e) en finances'), 'Expert(e) en finances');
  eq(titreNet('CONSULTANT(E) INTERNATIONAL(E) DE TERRAIN'), 'Consultant(e) international(e) de terrain');
  assert(L.extrait(`${'Mission très utile pour les équipes de terrain et leurs partenaires. '.repeat(40)}`).length <= 341);
});
test('offre lue dans la seule adresse (HCR, Gates)', () => {
  const b = brefWorkday('https://unhcr.wd3.myworkdayjobs.com/External/job/Dakar-RB-Senegal/Senior-PSP-Assistant--Donor-Care-_JR2669549-1', 'JR2669549-1');
  eq([b.titre, b.lieu, b.pays, b.ref], ['Senior PSP Assistant, Donor Care', 'Dakar', ['SN'], 'JR2669549-1']);
  eq(brefWorkday('https://x/External/job/Ghz-Beida-Chad/Driver_1', '1').lieu, 'Ghz Beida'); eq(brefWorkday('https://x/a/job/Bangui-Central-African-Republic/Driver_1', '1').lieu, 'Bangui');
});
test('postes ouverts de la CEDEAO', () => {
  const p = postesCedeao('<a href="https://www.ecowas.int/careers/">x</a><div><h3><a href="https://www.ecowas.int/jobs/it-assistant-2/">IT Assistant</a></h3><p>Closing date: 05/11/2026</p><a href="https://www.ecowas.int/jobs/it-assistant-2/">Read more</a></div>');
  eq(p, [{ ref: 'it-assistant-2', url: 'https://www.ecowas.int/jobs/it-assistant-2/', titre: 'IT Assistant', fin: '2026-11-05' }]);
  eq(postesCedeao('<div>No Job Available!</div>'), []);
});
test('normaliser : pays, titre et refus hors Afrique', () => {
  const s = { id: 'x', nom: 'X', famille: 'onu' };
  eq(normaliser({ ref: '2', titre: 'Driver (G-2), TA, Brazzaville, Congo (the)', pays: ['CD'], corps: '' }, s).p, ['CG']);
  eq(normaliser({ ref: '2', titre: 'Driver (G-2), TA, Brazzaville, Congo (the)', pays: ['CD'], corps: '' }, s).t, 'Driver');
  eq(normaliser({ ref: '1', titre: 'Officer', pays: [], corps: '' }, { id: 'x', nom: 'X', famille: 'ong' }), null);
});
test('titre court : ni lieu, ni contrat, ni nombre de postes', () => {
  const c = (t, v, p, o = 'OIM') => L.titreCourt({ t, v, p: [p], o });
  eq(c('Enumerator (Data and Research Unit) (Affiliated Contract) (Mekele with area coverage of Tigray Region)', 'Mekele', 'ET'), 'Enumerator (Data and Research Unit)');
  eq(c('Project Associate (CCCM)-Dolo Ado Duty Station-Affiliated Contractor-Required 1 position', 'Dollo Addo', 'ET'), 'Project Associate (CCCM)');
  eq(c('Administrative Assistant - Local post for Nationals of Egypt - Cairo, Egypt', 'Le Caire', 'EG', 'ONU Femmes'), 'Administrative Assistant');
  eq(c('Finance Associate Dar es Salaam, Tanzania', 'Dar es Salaam', 'TZ'), 'Finance Associate');
  eq(c('Manager, Transformation Project Management – HR Data Quality', '', 'KE'), 'Manager, Transformation Project Management – HR Data Quality'); eq(c('Driver', 'Adré', 'TD'), 'Driver');
});
test('poste national, international ou régional : jamais deviné', () => {
  const p = (titre, plus = {}) => L.portee({ titre, pays: ['EG'], ...plus });
  for (const t of ['Expert national en achats stratégiques', 'National Program Officer-MECC', 'Assistant Technique National', 'Consultant(e) expert(e) national(e) chargé(e) du dossier']) eq(p(t), 'nat');
  for (const t of ['International Consultant: Programme Analyst', 'International Infrastructure & equipment technical adviser', 'Expertise perlée internationale : achats', 'Consultance internationale : coordination', 'Consultant/Cabinet international pour l’état des lieux']) eq(p(t), 'int');
  for (const t of ['International Supply Chain Senior Officer', 'Adoption de la Norme internationale d’audit', 'Binôme d’experts international/national pour l’appui', 'Driver', 'Consultant pour la Politique nationale de santé']) eq(p(t), null);
  eq([p('Officer', { grade: 'NO-B' }), p('Officer', { grade: 'P-3' }), p('X', { corps: 'Type of role: National Staff' }), p('X', { corps: 'Prime d’expatriation de 10% du salaire' }), p('X', { corps: 'local and international staff' })], ['nat', 'int', 'nat', 'int', null]);
  eq([p('X', { e: { k: 'ua' } }), p('X', { e: { k: 'seul', pays: ['BJ', 'SN'] } }), p('X', { e: { k: 'seul', pays: ['EG'] } })], ['reg', 'reg', 'nat']);
  eq(L.eligibilite({ corps: 'The vacancy is open to Kenya Nationals only', pays: ['KE'] }), { k: 'seul', pays: ['KE'], res: false });
  eq(L.eligibilite({ corps: 'Profil\nNationalité : Congolaise,\n', pays: ['CD'] }), { k: 'seul', pays: ['CD'] }); eq(L.eligibilite({ corps: 'sans distinction de race, de nationalité ou de sexe', pays: ['CD'] }), null);
});
