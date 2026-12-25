// お手本の音声（端末の英語読み上げ）。同時に鳴らすのは1つだけ
const synth = globalThis.speechSynthesis || null;
let now = null; // いま鳴らしているもの {u, finish}
let voiceURI = null; // 保護者メニューで選んだ声

export const available = () => !!synth && 'SpeechSynthesisUtterance' in window;
export const useVoice = uri => { voiceURI = uri || null; };
export const englishVoices = () => available() ? synth.getVoices().filter(v => /^en[-_](US|GB)/i.test(v.lang)) : [];
// 声の一覧は遅れて届くことがあるので、少し待つ
export function waitVoices(ms = 1500) {
  if (!available() || synth.getVoices().length) return Promise.resolve();
  return new Promise(res => { synth.addEventListener?.('voiceschanged', res, {once: true}); setTimeout(res, ms); });
}
// 選んだ声 → アメリカ英語の標準の声 → アメリカ英語 → ほかの英語
export function pickVoice() {
  const vs = englishVoices(), us = vs.filter(v => /US/i.test(v.lang));
  return vs.find(v => v.voiceURI === voiceURI) || us.find(v => /^Samantha/.test(v.name)) || us.find(v => v.default) || us[0] || vs[0] || null;
}

export function stop() {
  if (!synth) return;
  if (now) now.finish('stopped');
  if (synth.speaking || synth.pending) synth.cancel();
}
// 「ゆっくり」のときの区切り方。a・an・the は次の語とつなげる。1文字だけの I は「大文字のI」と読まれないように小文字にする
export function chunks(text) {
  const out = [];
  for (const w of text.trim().split(/\s+/)) {
    if (/^(a|an|the)$/i.test(out.at(-1) || '')) out[out.length - 1] += ' ' + w; else out.push(w);
  }
  return out.length > 1 ? out.map(w => w === 'I' ? 'i' : w) : out;
}
const GAP = 350; // ことばとことばの間（ミリ秒）
// 読み上げる。戻り値：ended（最後まで鳴った）/ stopped（途中で止めた）/ failed（鳴らせなかった）
// onstart：音が鳴り始めたとき
// slow：iPad・iPhoneでは速さを下げてもほとんど変わらないので、ことばごとに間をあけて読む
export function say(text, {slow = false, onstart} = {}) {
  stop();
  if (!available()) return Promise.resolve('failed');
  return new Promise(res => {
    const list = slow ? chunks(text) : [text], v = pickVoice();
    let timer = null;
    const me = {u: null, finish: r => { if (now === me) { now = null; clearTimeout(timer); } res(r); }};
    now = me;
    const speak = i => {
      const u = me.u = new SpeechSynthesisUtterance(list[i]);
      u.lang = v ? v.lang.replace('_', '-') : 'en-US';
      if (v) u.voice = v;
      u.rate = slow ? 0.4 : 0.9;
      u.onstart = () => { if (now === me) { clearTimeout(timer); onstart?.(); } };
      u.onend = () => {
        if (now !== me) return; // 止めたあと
        clearTimeout(timer);
        if (i + 1 < list.length) timer = setTimeout(() => speak(i + 1), GAP); else me.finish('ended');
      };
      u.onerror = e => me.finish(e.error === 'canceled' || e.error === 'interrupted' ? 'stopped' : 'failed');
      timer = setTimeout(() => { me.finish('failed'); synth.cancel(); }, 4000); // 4秒たっても鳴り始めなければ失敗とする
      synth.speak(u);
    };
    speak(0);
  });
}
globalThis.document?.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
