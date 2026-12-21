// Проверка установки: у корня и у каждой игры свой manifest, значки и service worker,
// в кэше service worker перечислены все файлы игры, версия кэша совпадает с version.js.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const DOCS = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs');
let failed = 0;
const check = (cond, msg) => {
  if (!cond) { failed++; console.log('FAIL ' + msg); }
};

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

function checkApp(dir, label) {
  const mfPath = join(dir, 'manifest.webmanifest');
  check(existsSync(mfPath), `${label}: нет manifest.webmanifest`);
  if (!existsSync(mfPath)) return;
  const mf = JSON.parse(readFileSync(mfPath, 'utf8'));
  check(mf.id === './' && mf.scope === './' && mf.start_url === './', `${label}: id/scope/start_url должны быть ./`);
  check(mf.name && mf.short_name, `${label}: нет имени`);
  for (const ic of mf.icons) check(existsSync(join(dir, ic.src)), `${label}: нет значка ${ic.src}`);
  check(mf.icons.some((i) => i.sizes === '512x512'), `${label}: нужен значок 512`);
  check(mf.icons.some((i) => i.sizes === '192x192'), `${label}: нужен значок 192`);
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  check(html.includes('rel="manifest"'), `${label}: index.html без ссылки на manifest`);
  check(html.includes("register('sw.js')"), `${label}: index.html или main.js не регистрирует sw.js`);
  const sw = readFileSync(join(dir, 'sw.js'), 'utf8');
  return sw;
}

// корень
const rootSw = checkApp(DOCS, 'корень');
const { GAMES } = await import(join(DOCS, 'games.js'));
check(GAMES.length > 0, 'список игр пуст');
for (const f of ['index.html', 'games.js', 'manifest.webmanifest']) check(rootSw.includes(`'${f}'`), `корень: sw.js не кэширует ${f}`);

for (const g of GAMES) {
  const dir = join(DOCS, g.id);
  check(existsSync(dir), `${g.id}: нет папки`);
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  check(html.includes('rel="manifest"'), `${g.id}: нет ссылки на manifest`);
  const mfPath = join(dir, 'manifest.webmanifest');
  const mf = JSON.parse(readFileSync(mfPath, 'utf8'));
  check(mf.id === './' && mf.scope === './', `${g.id}: id/scope`);
  for (const ic of mf.icons) check(existsSync(join(dir, ic.src)), `${g.id}: нет значка ${ic.src}`);
  const sw = readFileSync(join(dir, 'sw.js'), 'utf8');
  const files = walk(dir).map((p) => relative(dir, p)).filter((p) => p !== 'sw.js');
  for (const f of files) check(sw.includes(`'${f}'`), `${g.id}: sw.js не кэширует ${f}`);
  const vpath = join(dir, 'js', 'version.js');
  if (existsSync(vpath)) {
    const v = /VERSION = '([^']+)'/.exec(readFileSync(vpath, 'utf8'))[1];
    check(sw.includes(`'${g.id}-${v}'`), `${g.id}: версия кэша sw.js не совпадает с version.js (${v})`);
    check(!v.split('.').includes('13'), `${g.id}: в номере версии не должно быть 13`);
  }
  const main = existsSync(join(dir, 'js', 'main.js')) ? readFileSync(join(dir, 'js', 'main.js'), 'utf8') : html;
  check(main.includes("register('sw.js')"), `${g.id}: не регистрирует sw.js`);
}

console.log(failed ? `pwa: ${failed} ошибок` : 'pwa: всё на месте');
process.exit(failed ? 1 : 0);
