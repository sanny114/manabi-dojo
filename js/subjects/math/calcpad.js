// 画面の中の小さなでんたくの見た目（計算道場と文章題たんていの共通。計算は calculator.js）
import {screen} from './calculator.js';

const KEYS = [1, 2, 3, 4, 5, 'del', 6, 7, 8, 9, 0, '.'];
export const pad = (more = '') => `<div class="pad wpad" role="group" aria-label="数字">${KEYS.map(k => k === 'del' ? '<button class="del" data-key="del">けす</button>' : k === '.' ? '<button class="dot" data-key="." aria-label="小数点">.</button>' : `<button data-key="${k}">${k}</button>`).join('')}${more}</div>`;
export const toggle = (cls = '') => `<button class="btn s ${cls}" data-calc>でんたく</button>`;
// use：答えの欄に入れるボタンの字（null なら出さない）
export const calcHTML = use => `<div class="calc" role="group" aria-label="でんたく" hidden><p class="lcd" role="status"></p>${pad(`${[...'＋−×÷'].map(k => `<button class="op" data-key="${k}">${k}</button>`).join('')}<button class="eq" data-key="＝">＝</button>`)}
      <div class="row tools"><button class="btn s" data-calc>とじる</button>${use === null ? '' : `<button class="btn" data-use>${use}</button>`}</div></div>`;
export function drawLcd(lcd, calc) {
  const t = screen(calc);
  lcd.innerHTML = t || '<small>でんたく</small>'; lcd.className = `lcd${t.length > 26 ? ' l' : t.length > 13 ? ' m' : ''}`;
}
export const PC = {'+': '＋', '-': '−', '*': '×', '/': '÷', '=': '＝', Enter: '＝', Backspace: 'del'}; // パソコンのキーボード
