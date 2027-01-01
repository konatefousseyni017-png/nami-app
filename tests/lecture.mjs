#!/usr/bin/env node
/**
 * Essai de lecture réelle : ouvre NAMI dans un vrai Chrome et attend que l'image avance, avec les vraies vidéos.
 * node tests/lecture.mjs [adresse] — par défaut, la version construite sur http://127.0.0.1:4173
 * ESSAIS=tout : toute la sélection et 30 films de l'ONF, au lieu de 12 titres.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const site = process.argv[2] ?? 'http://127.0.0.1:4173/', { titles } = JSON.parse(readFileSync(new URL('../public/data/sources.json', import.meta.url)));
const day = Math.floor(Date.now() / 864e5), own = titles.filter(t => !t.id.startsWith('nami-onf-')), onf = titles.filter(t => t.id.startsWith('nami-onf-') && t.seasons[0].episodes[0].sources[0].lang === 'VF');
// Chaque jour, des titres différents : la sélection entière passe en une dizaine de jours.
const turn = (l, n) => Array.from({ length: n }, (_, i) => l[(day * n + i) % l.length]), all = process.env.ESSAIS === 'tout', tests = all ? [...own, ...turn(onf, 30)] : [own.find(t => t.id === 'nami-sintel'), ...turn(own, 8), ...turn(onf, 3)];
const browser = await chromium.launch({ channel: process.env.CHROME ? undefined : 'chrome', executablePath: process.env.CHROME, args: ['--autoplay-policy=no-user-gesture-required'] }), rows = [];
async function one(t) {
  const c = await browser.newContext({ viewport: { width: 430, height: 932 }, locale: 'fr-CA', serviceWorkers: 'block' }), p = await c.newPage(), at = Date.now();
  let ok = false, note = '';
  try {
    await p.goto(`${site}#/lecture/${t.id}/auto/auto`);
    if (t.id.startsWith('nami-onf-')) {
      const f = await (await p.waitForSelector('iframe', { timeout: 20000 })).contentFrame();
      await f.waitForSelector('video', { state: 'attached', timeout: 20000 });
      await p.waitForTimeout(2500);
      const moving = () => f.evaluate(() => document.querySelector('video').currentTime);
      if (!await moving()) await f.locator('button').first().click({ timeout: 5000 }).catch(() => {});
      await f.waitForFunction(() => document.querySelector('video').currentTime > 2, null, { timeout: 35000 });
      note = `${(await moving()).toFixed(1)} s lues`;
    } else {
      await p.waitForFunction(() => document.querySelector('video')?.currentTime > 3, null, { timeout: 75000 });
      note = await p.evaluate(() => { const v = document.querySelector('video'); return `${v.videoWidth}×${v.videoHeight}, ${v.currentTime.toFixed(1)} s lues, lecteur ${document.querySelector('.srcs [aria-pressed=true] span')?.textContent ?? 'unique'}`; });
      // Un saut au milieu doit repartir : c'est là que les mauvais serveurs échouent.
      await p.evaluate(() => { const v = document.querySelector('video'); v.currentTime = v.duration / 2; });
      await p.waitForFunction(() => { const v = document.querySelector('video'); return v.currentTime > v.duration / 2 + 2; }, null, { timeout: 45000 });
      note += ', saut au milieu réussi';
    }
    ok = true;
  } catch (e) { note = `${note} ${e.message.split('\n')[0]}`.trim(); }
  await c.close();
  rows.push({ ok, title: t.title, note, s: Math.round((Date.now() - at) / 1000) });
  console.log(ok ? 'LU    ' : 'ÉCHEC ', t.title, '—', note, `(${Math.round((Date.now() - at) / 1000)} s)`);
}
const queue = [...tests];
await Promise.all(Array.from({ length: all ? 6 : 3 }, async () => { while (queue.length) await one(queue.shift()); }));
await browser.close();
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Essai de lecture réelle\n\n| Résultat | Titre | Détail |\n|---|---|---|\n${rows.map(r => `| ${r.ok ? 'Lu' : 'Échec'} | ${r.title} | ${r.note} |`).join('\n')}\n`);
const good = rows.filter(r => r.ok).length;
console.log(`${good} vidéos lues sur ${rows.length}.`);
process.exit(good < rows.length / 2 ? 1 : 0);
