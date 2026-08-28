// Playwright smoke-тест «Тихий Сад».
// Запуск:  node test/smoke.mjs
// Проверяет: загрузку без ошибок консоли, тест-хуки, протяжку граблями по
// песку (drag-доход), пассивный доход, покупку нового элемента сада
// (доход+коллекция), апгрейды, награды, переключатель языка, сейв/перезагрузку.
import { chromium } from 'playwright';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const url = 'file://' + resolve(__dirname, '..', 'index.html');

const errors = [];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 480, height: 900 } });
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(String(e)));

await page.goto(url);
await page.waitForFunction(() => typeof window.render_game_to_text === 'function', { timeout: 8000 });

let pass = 0, fail = 0;
const assert = (cond, msg) => { if (!cond) { console.error('FAIL:', msg); fail++; process.exitCode = 1; } else { console.log('ok  ', msg); pass++; } };
const state = async () => JSON.parse(await page.evaluate(() => window.render_game_to_text()));

let s0 = await state();
assert(typeof s0.coins === 'number', 'render_game_to_text returns state');
assert(s0.lvl === 1 && s0.items === 1, 'starts with 1 garden element (stone)');
assert(s0.seen === 1, 'collection seeded with starter');
assert(s0.ips >= 1, 'starter element gives passive income');

// протяжка граблями через тест-хук добавляет гармонию
await page.evaluate(() => window.__rake(1));
let s1 = await state();
assert(s1.coins > s0.coins, 'rake stroke (hook) increases harmony');

// реальная протяжка мышью по песочной клумбе тоже даёт доход
await page.mouse.move(140, 620);
await page.mouse.down();
await page.mouse.move(200, 630, { steps: 5 });
await page.mouse.move(260, 615, { steps: 5 });
await page.mouse.up();
let s1b = await state();
assert(s1b.coins > s1.coins, 'real drag on sand rakes too');

// пассивный доход через хук времени
await page.evaluate(() => window.advanceTime(10000));
let s2 = await state();
assert(s2.coins >= s1b.coins + s1b.ips * 9, 'passive income accrues over time');

// поставить новый элемент сада -> растут элементы, коллекция и доход
await page.evaluate(() => window.__grant(2000));
let before = await state();
let placed = await page.evaluate(() => window.__buyNextItem());
let after = await state();
assert(placed === true, 'can place a new garden element when affordable');
assert(after.items === before.items + 1, 'element count increases');
assert(after.lvl === before.lvl + 1, 'lvl (items) increases -> upgrade path works');
assert(after.seen === before.seen + 1, 'collection grows on new element');
assert(after.ips > before.ips, 'new element raises passive income');
assert(after.best >= after.items, 'best (leaderboard) tracks items');

// апгрейд «грабли» повышает доход за протяжку
await page.evaluate(() => window.__grant(100000));
let bR = await state();
let okR = await page.evaluate(() => window.__buyUp('rake'));
let aR = await state();
assert(okR && aR.rake === bR.rake + 1, 'rake upgrade applies');
assert(aR.rakeGain > bR.rakeGain, 'rake upgrade raises stroke gain');

// апгрейд «ветерок» повышает пассивный доход
let bW = await state();
let okW = await page.evaluate(() => window.__buyUp('wind'));
let aW = await state();
assert(okW && aW.wind === bW.wind + 1, 'wind upgrade applies');
assert(aW.ips > bW.ips, 'wind upgrade raises income');

// апгрейд «спокойный дух» удешевляет следующий элемент (upCost падает)
let bC = await state();
let okC = await page.evaluate(() => window.__buyUp('calm'));
let aC = await state();
assert(okC && aC.calm === bC.calm + 1, 'calm upgrade applies');
assert(aC.upCost <= bC.upCost, 'calm upgrade lowers next element price');

// награда ×2 удваивает доход
let bx = await state();
await page.click('#x2Btn');
let ax = await state();
assert(ax.x2 === true, 'harmony ×2 reward activates');
assert(ax.ips >= bx.ips * 2, 'income doubled while ×2 active');

// подарок начисляет гармонию
let bg = await state();
await page.click('#giftBtn');
let ag = await state();
assert(ag.coins > bg.coins, 'gift reward grants harmony');

// переключатель языка работает
let bl = await state();
await page.evaluate(() => window.__toggleLang());
let al = await state();
assert(al.lang !== bl.lang, 'language toggle switches lang');

// панели открываются без ошибок
await page.click('#shopBtn'); await page.waitForTimeout(120);
assert(await page.isVisible('#mBody .row'), 'garden shop renders rows');
await page.click('#mClose'); await page.waitForTimeout(80);
await page.click('#upBtn'); await page.waitForTimeout(120);
assert(await page.isVisible('#mBody .row'), 'upgrades panel renders row');
await page.click('#mClose'); await page.waitForTimeout(80);
await page.click('#collBtn'); await page.waitForTimeout(120);
assert(await page.isVisible('#mBody .coll'), 'collection grid renders');
await page.click('#mClose');

// сейв переживает перезагрузку
let pre = await state();
await page.evaluate(() => window.__rake(1));
await page.waitForTimeout(50);
await page.reload();
await page.waitForFunction(() => typeof window.render_game_to_text === 'function', { timeout: 8000 });
let post = await state();
assert(post.items === pre.items, 'garden roster survives reload');
assert(post.seen === pre.seen, 'collection survives reload');
assert(post.rake === pre.rake && post.wind === pre.wind && post.calm === pre.calm, 'upgrades survive reload');
assert(post.lang === pre.lang, 'language choice survives reload');

assert(errors.length === 0, 'no console/page errors' + (errors.length ? ' -> ' + errors.join(' | ') : ''));

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
console.log(process.exitCode ? 'SMOKE FAILED' : 'SMOKE PASSED');
