import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import fs from 'fs';
const man = JSON.parse(fs.readFileSync('/tmp/cadsel/cad_valogatas/manifest.json', 'utf8'));
const only = process.argv[2] ? process.argv[2].split(',') : Object.keys(man);
const out = '/tmp/glb'; fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader','--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERR ' + e.message));
await page.goto('http://localhost:5193/devtest/conv.html');
await page.waitForFunction(() => window.ready, null, { timeout: 60000 });
const res = fs.existsSync(out + '/_info.json') ? JSON.parse(fs.readFileSync(out + '/_info.json', 'utf8')) : {};
for (const code of only) {
  try {
    const r = await page.evaluate(([c, m]) => window.convert(c, m), [code, man[code].mode]);
    fs.writeFileSync(`${out}/${code}.glb`, Buffer.from(r.b64, 'base64'));
    res[code] = { mode: man[code].mode, bbox: r.bbox, tris: r.tris };
    console.log(code, r.tris, r.bbox.join(' '));
  } catch (e) { console.log('ERR', code, String(e).slice(0, 200)); }
}
fs.writeFileSync(out + '/_info.json', JSON.stringify(res));
await browser.close();
