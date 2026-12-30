// À lancer une fois (il faut Playwright) si les polices, les tailles ou les drapeaux changent : node outils/planche.cjs
// Dessine les lettres et les drapeaux dans Chromium et les range dans lib/planche.bin, lu par lib/image.mjs sans aucune dépendance.
const { chromium } = require('playwright'), { readFileSync, readdirSync, writeFileSync } = require('node:fs'), { gzipSync } = require('node:zlib'), { join } = require('node:path');
const R = join(__dirname, '..'), url = (f, t) => `data:${t};base64,${readFileSync(join(R, f)).toString('base64')}`;
const LETTRES = [...new Set([...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), ...Array.from({ length: 95 }, (_, i) => String.fromCharCode(161 + i)), ...'œŒŸšŠžŽčćğışŞńłőűāēīōūŋɓɗ‘’‚“”„–—…•€→'])].join('');
const STYLES = { titre: '600 66px Bric', moyen: '600 52px Bric', petit: '600 42px Bric', texte: '500 34px Int', marque: '650 36px Bric' };
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.setContent(`<style>@font-face{font-family:Bric;src:url(${url('site/polices/bricolage.woff2', 'font/woff2')});font-weight:200 800}@font-face{font-family:Int;src:url(${url('site/polices/inter.woff2', 'font/woff2')});font-weight:100 900}</style>`);
  const drapeaux = Object.fromEntries(readdirSync(join(R, 'site/drapeaux')).map((f) => [f.slice(0, 2).toUpperCase(), url(`site/drapeaux/${f}`, 'image/svg+xml')]));
  const r = await p.evaluate(async ({ LETTRES, STYLES, drapeaux }) => {
    const index = { styles: {}, drapeaux: { w: 64, h: 48, pos: {} } }, octets = [];
    for (const [nom, police] of Object.entries(STYLES)) {
      await document.fonts.load(police, 'Aé');
      const t = +police.match(/(\d+)px/)[1], h = Math.ceil(t * 1.35), base = Math.round(t), c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), l = {};
      for (const x of LETTRES) {
        g.font = police; const m = g.measureText(x), w = Math.ceil(m.width) + 6; c.width = w; c.height = h; g.font = police; g.fillText(x, 3, base);
        const d = g.getImageData(0, 0, w, h).data; l[x] = [octets.length, w, +m.width.toFixed(2)]; for (let i = 3; i < d.length; i += 4) octets.push(d[i]);
      }
      index.styles[nom] = { h, base, l };
    }
    for (const [iso, u] of Object.entries(drapeaux)) {
      const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = 64; c.height = 48; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 48); g.drawImage(i, 0, 0, 64, 48);
      const d = g.getImageData(0, 0, 64, 48).data; index.drapeaux.pos[iso] = octets.length; for (let k = 0; k < d.length; k += 4) octets.push(d[k], d[k + 1], d[k + 2]);
    }
    return { index, octets };
  }, { LETTRES, STYLES, drapeaux });
  await b.close();
  const j = Buffer.from(JSON.stringify(r.index)), n = Buffer.alloc(4); n.writeUInt32LE(j.length);
  writeFileSync(join(R, 'lib/planche.bin'), gzipSync(Buffer.concat([n, j, Buffer.from(r.octets)]), { level: 9 }));
})();
