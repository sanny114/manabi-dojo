// 確認用に、アプリを機種の大きさで開いて操作し、画面の写真を残す。使い方は SKILL.md
// 本番の保存場所には通信しない（tests/fake-supabase.js の仮のサーバーを使う）。子どもは架空の2人（テストA・テストB）
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import {chromium, webkit, devices, expect} from '@playwright/test';
import {FakeSupabase} from '../../../tests/fake-supabase.js';
import {register, pick, startAt, fakeVoice} from '../../../tests/helpers.js';

const PORT = 4175; // 自動テスト（4174）と重ならないようにする
const OUT = 'test-results/verify';
const DEVICES = {iphone: [webkit, devices['iPhone SE']], ipad: [webkit, devices['iPad (gen 7)']], pc: [chromium, devices['Desktop Chrome']]};

// steps({page, shot, later, fake, name}) を、機種ごとに1回ずつ呼ぶ。始まりは、テストAのホーム
export async function verify(steps, {names = ['iphone', 'ipad', 'pc'], date = '2026-12-20', voice = true} = {}) {
  fs.mkdirSync(OUT, {recursive: true});
  const server = spawn(process.execPath, ['tests/serve.mjs'], {env: {...process.env, PORT}, stdio: ['ignore', 'pipe', 'inherit']});
  let bad = 0;
  const problem = (...text) => { bad++; console.log('要確認：', ...text); };
  try {
    await new Promise((ok, ng) => { server.stdout.once('data', ok); server.once('close', () => ng(new Error(`ポート ${PORT} でサーバーを始められない`))); });
    await Promise.all(names.map(async name => { // 機種ごとに同時に動かす
      const [engine, device] = DEVICES[name], browser = await engine.launch();
      try {
        const context = await browser.newContext({...device, baseURL: `http://localhost:${PORT}`}), page = await context.newPage(), fake = new FakeSupabase();
        page.setDefaultTimeout(15_000);
        page.on('pageerror', e => problem(`${name}：画面のエラー`, e.message));
        await fake.install(page); await startAt(page, date); if (voice) await fakeVoice(page);
        await page.goto('/'); await register(page); await pick(page, 'テストA'); await page.locator('#stDays').waitFor();
        // n 日あとに、テストAがアプリを開き直したことにする（復習の確認用）
        const later = async n => { await page.evaluate(n => sessionStorage.setItem('test-off', Number(sessionStorage.getItem('test-off')) + n * 864e5), n); await page.goto('/'); await page.locator('.kids button, #stDays').first().waitFor(); if (await page.locator('.kids button').count()) await pick(page, 'テストA'); await page.locator('#stDays').waitFor(); };
        const shot = async label => {
          const path = `${OUT}/${name}-${label}.png`;
          await expect(page.locator('.toast')).toHaveCount(0, {timeout: 15_000}); await page.evaluate(() => document.fonts.ready); // お知らせの帯が消え、文字がそろってから撮る
          await page.screenshot({path, fullPage: true}); console.log(path);
          const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 0) problem(`${path} が横に ${over}px はみ出している`);
        };
        try { await steps({page, shot, later, fake, name}); } catch (e) { problem(`${name}：とちゅうで止まった`, e.message); await page.screenshot({path: `${OUT}/${name}-stopped.png`}); }
      } finally { await browser.close(); }
    }));
  } finally { server.kill(); }
  console.log(bad ? `要確認が ${bad} 件` : '操作は最後までできた。写真を見て確かめること');
  process.exitCode = bad ? 1 : 0;
}
