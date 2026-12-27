// 日付・シャッフル・文字の安全な表示など、小さな共通処理
const pad = n => String(n).padStart(2, '0');
// 端末の時刻での日付（YYYY-MM-DD）
export const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return localDate(new Date(y, m - 1, d + n)); };
export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// ファイルの保存に共有メニューを使うか。使うのは iPhone・iPad だけ（「“ファイル”に保存」がある。アイコンから開くと、ふつうのダウンロードが動かないことがある）。
// Windows などの共有メニューには保存がないので、共有できる端末でもダウンロードにする
export const shareToSave = files => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? files.find(f => navigator.canShare?.({files: [f]})) : undefined;
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
