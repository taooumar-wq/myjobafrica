import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
const racine = new URL('../', import.meta.url);
const { publiables } = await import('../build.mjs'); // construit le site
const { noter, fiche, message, restants } = await import('../public/commun.js');
const offres = JSON.parse(await readFile(new URL('public/offres.json', racine)));
const pr = { m: [0], x: 5, nat: 'BF', res: 'BJ', lg: ['fr'] };
const base = { id: 'a', t: 'T', o: 'O', f: 'ong', type: 'emploi', g: '', ct: '', v: '', p: ['BJ'], fin: '2099-01-01', m: [0], x: 5, l: ['fr'], e: { k: 'tous' }, u: 'https://x.org', r: '', d: '', dl: 'fr', c: '' };

test('score : maximum, nationalité, langue', () => {
  assert.equal(noter(base, pr).total, 100);
  assert(noter({ ...base, e: { k: 'seul', pays: ['BJ'] } }, pr).bloque); assert(!noter({ ...base, e: { k: 'seul', pays: ['BJ'], res: true } }, pr).bloque);
  assert(noter({ ...base, e: { k: 'sauf', pays: ['BF'] } }, pr).bloque); assert(noter({ ...base, e: { k: 'ua' } }, { ...pr, nat: 'XX', res: 'XX' }).bloque);
  assert.equal(noter({ ...base, l: ['en'] }, pr).total, 90);
});
test('le contenu des annonces est échappé', () => {
  const h = fiche({ ...base, t: '<img src=x onerror=alert(1)>', d: '<script>1</script>', u: 'javascript:alert(1)' }, { pr });
  assert(!/<img src=x|onerror=alert\(1\)>|<script|href="javascript/.test(h));
});
test('jours restants', () => { assert.equal(restants('2027-01-01', new Date(2026, 11, 31, 23)), 1); assert.equal(restants(null), null); });
test('toutes les offres publiées sont complètes et ouvertes', () => {
  assert(offres.length > 0);
  for (const o of offres) { assert(o.t && o.o && o.p.length && o.m.length && /^https:\/\//.test(o.u), o.id); assert(o.fin === null || restants(o.fin) >= 0, o.id); assert(o.d.length <= 600, `${o.id} : extrait trop long`); noter(o, pr); }
  assert.equal(new Set(offres.map((o) => o.id)).size, offres.length);
});
test('chaque offre a sa page et aucun lien interne n’est cassé', async () => {
  const pages = await readdir(new URL('public/offre/', racine)); assert.equal(pages.length, offres.length);
  for (const p of ['public/pays/index.html', 'public/a-propos/index.html', 'public/index.html', `public/offre/${pages[0]}/index.html`]) {
    const h = await readFile(new URL(p, racine), 'utf8');
    for (const [, l] of h.matchAll(/(?:href|src)="([^"#?]+)[^"]*"/g)) if (!/^https?:/.test(l)) await readFile(new URL(l.endsWith('/') ? `${l}index.html` : l, new URL(p, racine)));
  }
});
test('partage WhatsApp : court, un seul lieu, lien de la fiche', () => {
  assert.equal(message({ ...base, t: 'Enumerator (Data and Research Unit)', o: 'OIM', v: 'Mekele', p: ['ET'], fin: '2027-01-01', slug: 'enumerator-24794' }, 'https://x.org/'), '*Enumerator (Data and Research Unit)*\nOIM, Mekele (Éthiopie)\nDate limite : 1er janvier 2027\nhttps://x.org/offre/enumerator-24794/');
});
test('une offre de site relais s’efface devant celle de l’employeur', () => {
  const d = new Date('2026-12-30T12:00:00Z'), rw = { ...base, id: 'rw-4200001', t: 'Volontaire Finance', o: 'ACTED', v: 'Bohicon', fin: '2027-01-23', pub: '2026-12-23', vu: '2026-12-30', u: 'https://reliefweb.int/job/4200001/x', r: 'ReliefWeb', d: '' };
  const direct = { ...rw, id: 'x-1', u: 'https://www.acted.org/offre', r: '', fin: null, d: 'Mission.' };
  for (const l of [[rw, direct], [direct, rw]]) assert.deepEqual(publiables(l, d).map((o) => [o.id, o.fin]), [['x-1', '2027-01-23']]);
  assert.deepEqual(publiables([rw, { ...direct, id: 'sel-acted-1' }], d).map((o) => [o.id, o.fin, o.u, o.r, o.d]), [['sel-acted-1', '2027-01-23', rw.u, 'ReliefWeb', 'Mission.']]);
  assert.deepEqual(publiables([rw, { ...direct, id: 'sel-acted-1', u: 'https://www.acted.org/offre-12345' }], d).map((o) => [o.id, o.u, o.r]), [['sel-acted-1', 'https://www.acted.org/offre-12345', '']]);
});
