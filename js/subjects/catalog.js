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

const uniq = (list, key) => [...new Map(list.map(x => [key(x), x])).values()];
// 学年ぜんぶ：公開中の単元をまとめて、1つの大きな単元のように扱う。IDは g5 のように書く。parts に中の単元が入る
export const isWhole = id => /^g[1-6]$/.test(id);

// expand(単元, ファイルの中身)：教材ファイルから問題の一覧を作る
export function catalog(dir, expand) {
  const all = async () => (await loadJSON(`content/${dir}/units.json`)).units;
  const load = unit => loadJSON(`content/${dir}/${unit.unitId}.json`);
  const each = async (unit, fn) => (await Promise.all((unit.parts || [unit]).map(async u => fn(u, await load(u))))).flat();
  const listUnits = async grade => (await all()).filter(u => u.grade === grade).sort((a, b) => a.order - b.order);
  const whole = async grade => {
    const parts = (await listUnits(grade)).filter(u => u.status === 'open');
    return parts.length ? {
      unitId: `g${grade}`, grade, title: `${grade}年生`, status: 'open', parts, contentVersion: 'mix',
      modeIds: [...new Set(parts.flatMap(u => u.modeIds))], targets: uniq(parts.flatMap(u => u.targets), t => `${t.conceptId}\n${t.skill}`),
    } : null;
  };
  return {
    listUnits,
    getUnit: async unitId => isWhole(unitId) ? whole(Number(unitId[1])) : (await all()).find(u => u.unitId === unitId) || null,
    getQuestions: unit => each(unit, (u, j) => expand(u, j).map(q => ({...q, unitId: u.unitId, contentVersion: u.contentVersion}))),
    getWords: async unit => uniq(await each(unit, (u, j) => j.words || []), w => w.conceptId),
  };
}
