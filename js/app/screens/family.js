// おうちの人のページ：子どもごとに、スタンプと、どの教科をどれだけやったかを見る（保護者のアカウントの記録を読むだけ）
import {esc, localDate, addDays} from '../../core/util.js';
import {getMeta, setMeta} from '../../core/db.js';
import {daysOf} from '../../core/records.js';
import {accountKids, readRecords, readSpan, failed} from '../../core/cloud.js';
import {SUBJECTS} from '../../subjects/index.js';
import {go} from '../router.js';
import {toast, busy, saveError} from '../ui.js';
import {mark, monthDates, moveMonth, monthName, dayName, monthBar, calendar} from '../calendar.js';
import {openKanjiSet} from './parent.js';

const SHOWN = 'familyKids'; // だれを出すか（この端末だけの設定）
const WHY = {offline: 'インターネットにつながっていないため、記録を読めませんでした。', error: '記録を読めませんでした。少し待ってから、もう一度ためしてください。'};
const startOf = date => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d).toISOString(); };

// from〜to（両方ふくむ）の、子どもごと・日ごとの教科と問題の数（Map：子どものID → Map：日付 → Map：教科のID → 数）
async function readDays(ids, from, to, kanjiDays) {
  const {attempts, sessions, kanji} = await readRecords(ids, startOf(from), startOf(addDays(to, 1))), inside = d => d >= from && d <= to;
  return new Map(ids.map(id => {
    const mine = attempts.filter(a => a.profileId === id), written = kanji.filter(r => r.kid_id === id).map(r => localDate(new Date(r.at)));
    const days = daysOf(mine, sessions.filter(s => s.profileId === id && s.status === 'done' && s.endedAt), [...kanjiDays.get(id) || [], ...written]);
    const out = new Map([...days].filter(([d]) => inside(d)).map(([d, subjects]) => [d, new Map([...subjects.keys()].map(s => [s, 0]))]));
    const add = (d, s) => { const day = out.get(d); if (day) day.set(s, day.get(s) + 1); };
    for (const a of mine) if (a.first) add(a.localDate, a.subjectId); // やり直しは数えない。カードや発音の練習は数える
    for (const d of written) add(d, 'kanji');
    return [id, out];
  }));
}

export async function familyScreen(el) {
  el.innerHTML = '<nav><button class="btn s" id="back">← 保護者メニュー</button></nav><h2>おうちの人のページ</h2><div id="familyBox"></div>';
  el.querySelector('#back').onclick = () => go('#/parent');
  const box = el.querySelector('#familyBox');

  async function open() {
    box.innerHTML = '<p class="state" role="status">記録を読みこんでいます…</p>';
    try {
      const kids = await accountKids(), ids = (await getMeta(SHOWN)) || [], shown = kids.filter(k => ids.includes(k.id));
      if (shown.length) await board(shown); else choose(kids, []);
    } catch (e) {
      const why = failed(e);
      if (why === 'login') {
        box.innerHTML = '<section class="card"><p>この端末で、保護者のアカウントにログインすると見られます。「漢字の設定」でログインしてください。</p><button class="btn" id="login">漢字の設定をひらく</button></section>';
        box.querySelector('#login').onclick = openKanjiSet;
      } else {
        if (why === 'error') console.error(e);
        box.innerHTML = `<section class="card"><p role="alert">${WHY[why]}</p><button class="btn" id="retry">もう一度</button></section>`;
        box.querySelector('#retry').onclick = open;
      }
    }
  }

  function choose(kids, ids) {
    if (!kids.length) { box.innerHTML = '<section class="card"><p>このアカウントには、まだ子どもがいません。</p></section>'; return; }
    box.innerHTML = `<form class="card"><h3>だれを出しますか？</h3><p>この端末だけの設定です。選ばなかった子の記録も、そのまま残ります。</p>
      ${kids.map(k => `<label class="check"><input type="checkbox" value="${esc(k.id)}" ${ids.includes(k.id) ? 'checked' : ''}> ${esc(k.name)}</label>`).join('')}
      <p class="msg ng" role="alert"></p><p><button class="btn">決定</button></p></form>`;
    box.querySelector('form').onsubmit = e => {
      e.preventDefault();
      const now = [...box.querySelectorAll('input:checked')].map(i => i.value), msg = box.querySelector('.msg');
      if (!now.length) { msg.textContent = 'ひとり以上 選んでください'; return; }
      busy(box.querySelector('.btn'), async () => {
        try { await setMeta(SHOWN, now); } catch (err) { msg.textContent = saveError(err); return; }
        await open();
      });
    };
  }

  async function board(shown) {
    const ids = shown.map(k => k.id), today = localDate(), last = today.slice(0, 7);
    const {kanjiDays, totals, oldest} = await readSpan(ids);
    const first = [last, ...oldest ? [localDate(new Date(oldest)).slice(0, 7)] : [], ...[...kanjiDays.values()].flat().map(d => d.slice(0, 7))].sort()[0];
    const days = await readDays(ids, `${last}-01`, today, kanjiDays), have = new Set([last]), readAt = new Date();
    const picked = new Map(ids.filter(id => days.get(id).has(today)).map(id => [id, today]));
    let month = last;

    const card = k => {
      const mine = days.get(k.id), date = picked.get(k.id), past = monthDates(month).filter(d => d <= today);
      const subjectsOf = d => SUBJECTS.filter(s => mine.get(d)?.has(s.id));
      const rows = SUBJECTS.map(s => [s, past.filter(d => mine.get(d)?.has(s.id))]).filter(([s, ds]) => ds.length || ['open', 'guide'].includes(s.status));
      return `<div class="kidhead"><h3>${esc(k.name)}</h3>${mine.has(today) ? '<b class="got">★ きょう スタンプあり</b>' : '<b class="got yet">きょうは まだ</b>'}</div>
        <table><thead><tr><th scope="col">${month === last ? '今月' : monthName(month, today)}</th><th scope="col">やった日</th><th scope="col">こたえた問題</th></tr></thead><tbody>${rows.map(([s, ds]) => `<tr data-subject="${s.id}"><th scope="row">${mark(s)} ${esc(s.title)}</th><td>${ds.length}日</td><td>${ds.reduce((n, d) => n + mine.get(d).get(s.id), 0)}問</td></tr>`).join('')}</tbody></table>
        <p>はじめから今まで <b class="total">${totals.get(k.id)}問</b><br><span class="note">ホームの「こたえた問題」と同じ数え方です</span></p>
        <p>${monthName(month, today)}の スタンプ <b class="count">${past.filter(d => mine.has(d)).length}日</b> <span class="note">/ ${past.length}日</span></p>
        ${calendar({month, today, picked: date, has: d => mine.has(d), subjectsOf})}
        <p class="dayline" aria-live="polite">${date ? `<b>${dayName(date)}</b>${subjectsOf(date).map(s => `<span>${mark(s)} ${esc(s.title)}${mine.get(date).get(s.id) ? ` ${mine.get(date).get(s.id)}問` : ''}</span>`).join('')}` : '<span class="note">★の日を押すと、その日の教科と問題の数が出ます</span>'}</p>`;
    };
    const draw = () => {
      box.innerHTML = `<div class="calbox">${monthBar(monthName(month, today), month > first, month < last)}
        <p class="row readat"><span class="state" id="readAt">${readAt.getMonth() + 1}月${readAt.getDate()}日 ${readAt.getHours()}:${String(readAt.getMinutes()).padStart(2, '0')} に読みこみ</span><button class="link" id="reload">読みこみ直す</button></p></div>
        ${shown.map(k => `<section class="card calbox kid" data-kid="${esc(k.id)}" style="--kc:${/^#[0-9a-f]{6}$/i.test(k.color) ? k.color : '#ff5d73'}">${card(k)}</section>`).join('')}
        <div class="calbox"><ul class="plain note"><li>「端末どうしで記録をそろえる」を始めていない端末でやった英語などは、ここに出ません</li><li>月の表の問題の数には、単語カードと発音の練習も入ります。英語などの、同じ問題のやり直しは入りません</li><li>「はじめから今まで」には、単語カードと発音の練習は入りません。漢字の数え方も少しちがうため、月の合計より少なく見えることがあります</li></ul>
        <button class="btn s" id="choose">だれを出すか 選び直す</button></div>`;
      box.querySelector('#reload').onclick = open;
      box.querySelector('#choose').onclick = e => busy(e.target, async () => {
        try { choose(await accountKids(), ids); window.scrollTo(0, 0); } catch (err) { console.error(err); toast('読みこめませんでした。もう一度ためしてください'); }
      });
      for (const b of box.querySelectorAll('[data-move]')) b.onclick = () => busy(b, () => move(Number(b.dataset.move)));
      for (const s of box.querySelectorAll('.kid')) s.onclick = e => {
        const b = e.target.closest('[data-date]');
        if (!b) return;
        picked.set(s.dataset.kid, b.dataset.date);
        s.innerHTML = card(shown.find(k => k.id === s.dataset.kid));
        s.querySelector(`[data-date="${b.dataset.date}"]`).focus({preventScroll: true});
      };
    };
    // ほかの月は、開いたときに読む
    const move = async n => {
      const to = moveMonth(month, n);
      if (!have.has(to)) {
        const dates = monthDates(to);
        try { for (const [id, more] of await readDays(ids, dates[0], dates.at(-1), kanjiDays)) for (const [d, x] of more) days.get(id).set(d, x); }
        catch (e) { console.error(e); if (box.isConnected) toast('読みこめませんでした。もう一度ためしてください'); return; }
        have.add(to);
      }
      month = to; picked.clear();
      draw();
      (box.querySelector(`[data-move="${n}"]:enabled`) || box.querySelector('[data-move]:enabled'))?.focus({preventScroll: true});
    };
    draw();
  }
  open();
}
