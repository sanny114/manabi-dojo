// 教材データ（content/<教科>/）の読み方。全教科で共通に使える
export async function loadJSON(path) {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`${path} を読みこめませんでした（${r.status}）`);
  return r.json();
}
export function catalog(dir) {
  let units = null;
  const all = () => {
    units ||= loadJSON(`content/${dir}/units.json`).then(j => j.units);
    units.catch(() => { units = null; }); // 失敗したら、次にもう一度読む
    return units;
  };
  return {
    listUnits: async grade => (await all()).filter(u => u.grade === grade).sort((a, b) => a.order - b.order),
    getUnit: async unitId => (await all()).find(u => u.unitId === unitId) || null,
  };
}
