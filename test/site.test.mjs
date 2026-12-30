import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const racine = new URL('../', import.meta.url);
execFileSync(process.execPath, ['build.mjs'], { cwd: racine });
const { noter, fiche, message, restants } = await import('../public/commun.js');
const offres = JSON.parse(await readFile(new URL('public/offres.json', racine)));
const { archiver } = await import('../lib/archive.mjs'), { aAnnoncer, bilan, choisir } = await import('../lib/alerte.mjs'), { envoyer, premier } = await import('../alerte.mjs'), { couper } = await import('../lib/image.mjs');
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
  const pages = await readdir(new URL('public/offre/', racine)); for (const o of offres) assert(pages.includes(o.slug), o.id);
  for (const p of ['public/pays/index.html', 'public/a-propos/index.html', 'public/index.html', 'public/nouveautes/index.html', 'public/alertes/index.html', 'public/employeurs/index.html', 'public/metiers/index.html', `public/offre/${pages[0]}/index.html`]) {
    const h = await readFile(new URL(p, racine), 'utf8');
    for (const [, l] of h.matchAll(/(?:href|src)="([^"#?]+)[^"]*"/g)) if (!/^https?:/.test(l)) await readFile(new URL(l.endsWith('/') ? `${l}index.html` : l, new URL(p, racine)));
  }
});
test('partage WhatsApp : court, un seul lieu, lien de la fiche', () => {
  assert.equal(message({ ...base, t: 'Enumerator (Data and Research Unit)', o: 'OIM', v: 'Mekele', p: ['ET'], fin: '2027-01-01', slug: 'enumerator-24794' }, 'https://x.org/'), '*Enumerator (Data and Research Unit)*\nOIM, Mekele (Éthiopie)\nDate limite : 1er janvier 2027\nhttps://x.org/offre/enumerator-24794/');
});

test('listes : chaque sujet proposé dans les alertes a son flux, chaque page du plan du site existe', async () => {
  const lire = (p) => readFile(new URL(`public/${p}`, racine), 'utf8'), h = await lire('alertes/index.html'), v = [...h.matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
  assert(v.length > 40); for (const f of v) assert.match(await lire(`flux/${f}.xml`), /<item>/);
  const site = JSON.parse(await readFile(new URL('config/site.json', racine))).url, plan = [...(await lire('sitemap.xml')).matchAll(/<loc>([^<]+)/g)].map((m) => m[1].replace(process.env.SITE_URL ?? site, ''));
  assert.equal(new Set(plan).size, plan.length); for (const p of plan) assert(!(await lire(`${p.slice(1)}index.html`)).includes('content="noindex"'), p);
});
test('données structurées lisibles, sans annonce d’emploi (textes incomplets, employeurs non consultés)', async () => {
  const h = await readFile(new URL(`public/offre/${offres[0].slug}/index.html`, racine), 'utf8'), j = [...h.matchAll(/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  assert.deepEqual(j.map((x) => x['@type']), ['BreadcrumbList']); assert.equal(j[0].itemListElement.length, 3);
});
test('archive : une offre close reste 45 jours, une offre revenue en sort', () => {
  const o = (id, fin) => ({ ...base, id, fin }), l = [o('a-1', '2026-12-29'), o('a-2', null), o('a-3', null), o('sel-1', '2026-12-31')];
  const c = archiver([{ id: 'vieux', clos: '2026-11-01' }, { id: 'a-3', clos: '2026-12-29' }], l, new Set(['a-1', 'a-3']), '2026-12-30');
  assert.deepEqual(c.map((x) => [x.id, x.clos]), [['a-1', '2026-12-30'], ['a-2', '2026-12-30']]); assert(!('d' in c[0]));
});
test('annonce du jour : bonnes offres, variées, sous la limite de Telegram, une fois par jour', () => {
  const o = (id, aj, plus = {}) => ({ ...base, id, aj, slug: id, ...plus }), j = '2026-12-31';
  assert.deepEqual(aAnnoncer([o('x-1', j), o('x-2', '2026-12-30'), o('sel-1', '2026-12-30'), o('sel-2', j), o('x-3', j, { fin: j })], j).map((x) => x.id), ['x-1', 'sel-1']);
  assert.deepEqual(choisir([o('a', j), o('b', j), o('c', j, { o: 'Q' })], 2).map((x) => x.o).sort(), ['O', 'Q']);
  const t = bilan(Array.from({ length: 60 }, (_, i) => o(`x-${i}`, j, { t: 'Titre long '.repeat(11), o: `Org ${i}` })), j, 'https://x.org'); assert(t.length <= 3800 && t.includes('60 nouvelles offres') && t.includes('/nouveautes/')); assert.equal(bilan([], j, ''), '');
  assert(premier({ a: { ok: true, le: '2026-12-30' }, b: { ok: false, le: j } }, j)); assert(!premier({ a: { ok: true, le: j } }, j));
});
test('Telegram : le jeton n’apparaît jamais dans une erreur', async () => {
  const vrai = globalThis.fetch; let corps; globalThis.fetch = async (u, r) => { corps = JSON.parse(r.body); return new Response('', { status: 401 }); };
  try { await assert.rejects(envoyer('*A*', { jeton: 'SECRET', canal: '@c' }), (e) => !/SECRET/.test(e.message) && /401/.test(e.message)); assert.deepEqual([corps.chat_id, corps.text], ['@c', 'A']); } finally { globalThis.fetch = vrai; }
});
test('aperçu des liens : une image valable et légère par page partagée', async () => {
  for (const p of ['index.html', `offre/${offres[0].slug}/index.html`, 'pays/index.html', 'metier/finance/index.html']) {
    const h = await readFile(new URL(`public/${p}`, racine), 'utf8'), u = h.match(/og:image" content="[^"]*\/(apercu\/[^"]+\.png)"/)[1], b = await readFile(new URL(`public/${u}`, racine));
    assert.equal(b.toString('latin1', 1, 4), 'PNG'); assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [1200, 630]); assert(b.length < 200000, p);
  }
  assert(couper('Un titre très long '.repeat(9), 'titre', 960).length > 3); assert.deepEqual(couper('Ọlá 漢 a', 'texte', 960).length, 1);
});
