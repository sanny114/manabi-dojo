// 教材データ（content/<教科>/）の読み方。全教科で共通に使える
const files = new Map(); // 一度読んだファイルは、アプリを開いているあいだ使い回す
export function loadJSON(path) {
  if (!files.has(path)) {
    const p = fetch(path).then(r => { if (!r.ok) throw new Error(`${path} を読みこめませんでした（${r.status}）`); return r.json(); });
    files.set(path, p);
    p.catch(() => { files.delete(path); }); // 失敗したら、次にもう一度読む
  }
  return files.get(path);
}

// 同じものが2つあれば、先のもの（やさしい学年のほう）を残す
const uniq = (list, key) => [...new Map(list.map(x => [key(x), x]).reverse()).values()].reverse();
// 公開中の単元をいくつかまとめて、1つの大きな単元のように扱う。parts に中の単元が入る。
//   ID … range：子どもが選んだ「出すはんい」（range.js） / all：公開中の全部 / g5 など：学年ぜんぶ
export const isWhole = id => /^(g[1-6]|all|range)$/.test(id);
export const bundle = (unitId, title, parts) => parts.length ? {
  unitId, title, status: 'open', parts, contentVersion: 'mix',
  modeIds: [...new Set(parts.flatMap(u => u.modeIds))], targets: uniq(parts.flatMap(u => u.targets), t => `${t.conceptId}\n${t.skill}`),
} : null;

// expand(単元, ファイルの中身)：教材ファイルから問題の一覧を作る
export function catalog(dir, expand) {
  const all = async () => (await loadJSON(`content/${dir}/units.json`)).units;
  const load = unit => loadJSON(`content/${dir}/${unit.unitId}.json`);
  const each = async (unit, fn) => (await Promise.all((unit.parts || [unit]).map(async u => fn(u, await load(u))))).flat();
  const listUnits = async grade => (await all()).filter(u => u.grade === grade).sort((a, b) => a.order - b.order);
  const openUnits = async () => (await all()).filter(u => u.status === 'open').sort((a, b) => a.grade - b.grade || a.order - b.order);
  const whole = async id => bundle(id, id === 'all' ? 'ぜんぶ' : `${id[1]}年生`, (await openUnits()).filter(u => id === 'all' || u.grade === Number(id[1])));
  return {
    listUnits, openUnits,
    getUnit: async unitId => unitId !== 'range' && isWhole(unitId) ? whole(unitId) : (await all()).find(u => u.unitId === unitId) || null,
    getQuestions: unit => each(unit, (u, j) => expand(u, j).map(q => ({...q, unitId: u.unitId, grade: u.grade, contentVersion: u.contentVersion}))),
    getWords: async unit => uniq(await each(unit, (u, j) => j.words || []), w => w.conceptId),
  };
}
