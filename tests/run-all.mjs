// 全部のテストを、機種ごとに分けて同時に流す（1つでも失敗したら失敗で終わる）
import {spawn} from 'node:child_process';
import os from 'node:os';

const PROJECTS = ['chromium', 'ipad', 'iphone'];
const base = Math.max(1, Math.min(5, Math.floor(os.cpus().length / 4)));
const workers = p => p === 'chromium' ? base : Math.ceil(base * 1.6); // iPadとiPhoneの分は時間がかかるので多めにする
const run = (args, opt = {}) => spawn(process.execPath, args, {stdio: ['ignore', 'pipe', 'pipe'], ...opt});
const finish = p => new Promise(res => { let out = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; }); p.on('close', code => res({code, out})); });

const server = run(['tests/serve.mjs']);
await Promise.race([new Promise(r => server.stdout.once('data', r)), new Promise(r => server.once('close', r))]);
const results = await Promise.all([
  finish(run(['tools/check-content.mjs'])),
  ...PROJECTS.map(p => finish(run(['node_modules/@playwright/test/cli.js', 'test', `--project=${p}`, `--workers=${workers(p)}`, `--output=test-results/${p}`, '--reporter=line']))),
]);
server.kill();
['教材', ...PROJECTS].forEach((name, i) => {
  const {code, out} = results[i];
  console.log(`== ${name}：${code ? '失敗' : '成功'}`);
  console.log(code || i === 0 ? out.trim() : out.trim().split('\n').at(-1).trim());
});
process.exit(results.some(r => r.code) ? 1 : 0);
