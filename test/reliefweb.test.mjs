import test from 'node:test';
import assert from 'node:assert/strict';
import { adresseReliefweb, annonceReliefweb, reliefweb } from '../sources/reliefweb.mjs';
import { normaliser } from '../collecte.mjs';
const S = { id: 'rw', nom: 'ReliefWeb', famille: 'int', cle: 'CLE_ESSAI' };
const item = (f = {}) => ({ id: '4200001', fields: { title: "Tchad : Volontaire Finance Pays - N'djaména", 'body-html': '<p>Sous la responsabilité du Responsable Finance, le volontaire appuie la comptabilité du bureau et le suivi des dépenses.</p>', url_alias: 'https://reliefweb.int/job/4200001/tchad-volontaire', country: [{ iso3: 'tcd' }], city: [{ name: "N'Djamena" }], source: [{ name: 'Agency for Technical Cooperation and Development', shortname: 'ACTED', type: { name: 'Non-governmental Organization' } }], date: { created: '2026-12-23T10:00:00+00:00', closing: '2027-01-23T00:00:00+00:00' }, type: [{ name: 'Volunteer Opportunity' }], experience: [{ name: '3-4 years' }], career_categories: [{ name: 'Administration/Finance' }], ...f } });
test('ReliefWeb : une réponse devient une offre complète', () => {
  const o = normaliser(annonceReliefweb(item()), S);
  assert.deepEqual([o.id, o.t, o.o, o.f, o.type, o.v, o.p, o.fin, o.pub, o.x, o.m[0], o.r, o.dl, o.d], ['rw-4200001', "Volontaire Finance Pays - N'djaména", 'ACTED', 'ong', 'stage', "N'Djamena", ['TD'], '2027-01-23', '2026-12-23', 3, 9, 'ReliefWeb', 'fr', '']);
});
test('ReliefWeb : écarte les employeurs déjà lus, le hors Afrique et les adresses étrangères', () => {
  assert.equal(annonceReliefweb(item({ source: [{ name: 'International Organization for Migration', shortname: 'IOM' }] })), null);
  assert.equal(annonceReliefweb(item({ country: [{ iso3: 'syr' }] })), null); assert.equal(annonceReliefweb(item({ url_alias: 'https://exemple.com/job/1' })), null); assert.equal(annonceReliefweb({ id: 1 }), null);
  assert.deepEqual(annonceReliefweb(item({ country: [{ iso3: 'cod' }, { iso3: 'syr' }, { iso3: 'cog' }] })).pays, ['CD', 'CG']);
  assert.equal(annonceReliefweb(item({ title: 'Finance Officer Chad: Grants' })).titre, 'Finance Officer Chad: Grants');
});
test('ReliefWeb : lit toutes les pages', async () => {
  const vrai = globalThis.fetch, vus = []; process.env.CLE_ESSAI = 'essai-123';
  globalThis.fetch = async (u) => { const p = new URL(u).searchParams, d = +p.get('offset'); vus.push(d); assert.equal(p.get('appname'), 'essai-123'); return Response.json({ totalCount: 1001, data: Array.from({ length: d ? 1 : 1000 }, (_, i) => ({ ...item(), id: String(d + i) })) }); };
  try { assert.equal((await reliefweb(S)).length, 1001); assert.deepEqual(vus, [0, 1000]); } finally { globalThis.fetch = vrai; delete process.env.CLE_ESSAI; }
  assert.equal(new URL(adresseReliefweb('x')).searchParams.getAll('filter[value][]').length, 54);
});
