// Headless-генерация магазинных ассетов (без внешних image-API).
// Делает: скриншоты геймплея с реального билда (RU+EN) + обложки RU/EN + иконку из card.html.
// Запуск из папки игры:  node test/make-assets.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { mkdirSync } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const out = resolve(root, 'store-assets');
mkdirSync(out, { recursive: true });
const gameUrl = 'file://' + resolve(root, 'index.html');
const cardUrl = 'file://' + resolve(root, 'store', 'card.html');

// ---- CONFIG ----
// Герой обложки — врата тории на закате, векторный (не эмодзи).
const HERO = '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">'
  + '<g stroke="#3E2A1E" stroke-width="4.2" stroke-linejoin="round" stroke-linecap="round">'
  + '<rect x="24" y="34" width="11" height="52" rx="2" fill="#B94A3E"/>'
  + '<rect x="65" y="34" width="11" height="52" rx="2" fill="#B94A3E"/>'
  + '<path d="M14 40 L86 40 L78 28 L22 28 Z" fill="#B94A3E"/>'
  + '<rect x="18" y="46" width="64" height="8" rx="2" fill="#B94A3E"/>'
  + '</g>'
  + '<rect x="10" y="22" width="80" height="6" rx="2" fill="#3E2A1E"/>'
  + '<ellipse cx="29" cy="46" rx="3" ry="9" fill="#FFFFFF" opacity=".35"/>'
  + '<circle cx="50" cy="70" r="16" fill="#F2B84E" opacity=".55"/>'
  + '</svg>';
const CONFIG = {
  titleRu: 'Тихий Сад', titleEn: 'Quiet Garden',
  subRu: 'Разровняй песок · собери сад', subEn: 'Rake the sand · build your garden',
  heroSvg: HERO,
  accent: '#C97B52', bg: '#F0C9A0', ink: '#3E4A3D',
  // характерные экраны: [имя файла, скрипт подготовки состояния через хуки]
  shots: [
    ['d1-start',      async p => { for(let i=0;i<10;i++) await p.evaluate(()=>window.__rake(1)); }],
    ['d2-raking',     async p => { await p.evaluate(()=>window.__grant(30000));
                                   for(let i=0;i<3;i++) await p.evaluate(()=>window.__buyNextItem());
                                   await p.mouse.move(760,700); await p.mouse.down();
                                   await p.mouse.move(900,720,{steps:6}); await p.mouse.move(1040,690,{steps:6});
                                   await p.mouse.up(); }],
    ['d3-shop',       async p => { await p.evaluate(()=>{ window.__grant(80000); }); await p.click('#shopBtn'); }],
    ['d4-upgrades',   async p => { await p.evaluate(()=>window.__grant(250000)); await p.click('#upBtn'); }],
    ['d5-collection', async p => { await p.evaluate(()=>window.__grant(400000));
                                   for(let i=0;i<8;i++) await p.evaluate(()=>window.__buyNextItem());
                                   await p.click('#collBtn'); }],
  ],
};

const browser = await chromium.launch();

async function shot(url, w, h, file, prep, locale) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale });
  await page.goto(url);
  await page.waitForTimeout(500);
  if (prep) await prep(page);
  // скрыть любой активный toast (подсказка/подарок/новый элемент) перед снимком — чистый кадр
  await page.evaluate(() => { const t = document.getElementById('toast'); if (t) t.classList.remove('on'); });
  await page.waitForTimeout(350);
  await page.screenshot({ path: resolve(out, file) });
  await page.close();
  console.log('saved', file);
}

// Скриншоты геймплея (десктоп 1920x1080) — RU и EN локали (авто-язык через navigator.language)
for (const [name, prep] of CONFIG.shots) {
  await shot(gameUrl, 1920, 1080, name + '.png',    prep, 'ru-RU');
  await shot(gameUrl, 1920, 1080, name + '-en.png', prep, 'en-US');
}

// Обложки 800x470 и иконка 512x512 из card.html
const card = (o) => cardUrl + '?' + new URLSearchParams(o).toString();
await shot(card({ w:800,h:470,mode:'cover',title:CONFIG.titleRu,sub:CONFIG.subRu,heroSvg:CONFIG.heroSvg,accent:CONFIG.accent,bg:CONFIG.bg,ink:CONFIG.ink }), 800, 470, 'cover.png');
await shot(card({ w:800,h:470,mode:'cover',title:CONFIG.titleEn,sub:CONFIG.subEn,heroSvg:CONFIG.heroSvg,accent:CONFIG.accent,bg:CONFIG.bg,ink:CONFIG.ink }), 800, 470, 'cover-en.png');
await shot(card({ w:512,h:512,mode:'icon',heroSvg:CONFIG.heroSvg,accent:CONFIG.accent,bg:CONFIG.bg,ink:CONFIG.ink }), 512, 512, 'icon.png');

await browser.close();
console.log('\nАссеты готовы в', out);
