// どの画面でも使う部品：小さな窓・お知らせ
// up：画面の上に出す（下にボタンがある画面で、ボタンをかくさないため）
export function toast(text, {up = false} = {}) {
  const d = document.createElement('div');
  d.className = up ? 'toast up' : 'toast'; d.setAttribute('role', 'status'); d.textContent = text;
  document.body.append(d);
  setTimeout(() => d.remove(), 2600);
}
// 小さな窓を出し、押されたボタンの data-close の値を返す（閉じただけなら ''）。html に入れる名前などは esc() を通すこと
export function dialog(html, setup) {
  return new Promise(res => {
    const d = document.createElement('dialog');
    d.innerHTML = html;
    d.addEventListener('click', e => { const b = e.target.closest('[data-close]'); if (b) d.close(b.dataset.close); });
    d.addEventListener('close', () => { d.remove(); res(d.returnValue || ''); });
    document.body.append(d);
    setup?.(d);
    d.showModal();
  });
}
// ボタンの処理中は、もう一度押せないようにする
export async function busy(button, fn) {
  if (button.disabled) return;
  button.disabled = true;
  try { return await fn(); } finally { button.disabled = false; }
}
export const saveError = e => {
  console.error(e);
  return e && e.name === 'QuotaExceededError'
    ? '端末の空きが足りず、保存できませんでした'
    : '記録を保存できませんでした';
};
