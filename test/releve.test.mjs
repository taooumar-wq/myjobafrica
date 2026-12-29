import test from 'node:test';
import assert from 'node:assert/strict';
import { verifier, fusionner } from '../releve.mjs';
const auj = '2026-12-30', b = { employeur: 'HCR', titre: 'Field Associate', url: 'https://unhcr.wd3.myworkdayjobs.com/en-US/External/job/Field-Associate_JR2670803-2', pays: ['TD'], ville: 'Adré', fin: '2027-01-08', grade: 'G6' };
test('relevé : une trouvaille correcte devient une offre', () => { const { offre: o } = verifier(b, auj); assert.equal(o.id, 'sel-hcr-jr2670803'); assert.equal(o.g, 'G-6'); assert.equal(o.e.k, 'seul'); assert.equal(o.o, 'HCR'); });
test('relevé : refus des adresses étrangères, des offres closes, internes ou hors Afrique', () => {
  for (const x of [{ url: 'https://unhcr.exemple.com/job/1' }, { url: 'http://unhcr.wd3.myworkdayjobs.com/External/a' }, { url: 'https://unhcr.wd3.myworkdayjobs.com/en-US/FormerStaff/job/A_JR1' }, { fin: '2026-12-01' }, { fin: 'bientôt' }, { pays: ['FR'] }, { employeur: 'Autre' }, { titre: '' }]) assert(verifier({ ...b, ...x }, auj).refus, JSON.stringify(x));
});
test('relevé : pas de doublon, et retrait de ce qui est clos ou perdu de vue', () => {
  const o = verifier(b, auj).offre, vieux = { ...o, id: 'sel-ancien', vu: '2026-12-20', fin: '2027-01-04' };
  const r = fusionner([vieux, { ...o, id: 'x', u: 'https://a.b/1', t: 'Clos', fin: '2026-12-29' }, { ...o, id: 'y', u: 'https://a.b/2', t: 'Perdu', fin: null, vu: '2026-12-01' }], [o], auj);
  assert.deepEqual(r.selection.map((x) => [x.id, x.fin, x.vu]), [['sel-ancien', '2027-01-08', auj]]); assert.deepEqual(r.bilan, { ajoutees: 0, confirmees: 1, retirees: 2 });
});
test('relevé : une date ambiguë ne ferme pas l’offre, et l’avertissement part quand la date est sûre', () => {
  const o = verifier({ ...b, fin: undefined, dateDouteuse: '03/01/2027' }, auj).offre; assert.equal(o.fin, null); assert.match(o.c, /03\/01\/2027/);
  const r = fusionner([{ ...verifier(b, auj).offre, c: 'Master.' }], [o], auj).selection[0]; assert.equal(r.fin, null); assert.match(r.c, /attendre\. Master\.$/);
  const s = fusionner([r], [verifier(b, auj).offre], auj).selection[0]; assert.equal(s.fin, '2027-01-08'); assert.equal(s.c, 'Master.');
});
