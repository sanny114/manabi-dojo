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
// 読み上げる。戻り値：ended（最後まで鳴った）/ stopped（途中で止めた）/ failed（鳴らせなかった）
export function say(text, {slow = false} = {}) {
  stop();
  if (!available()) return Promise.resolve('failed');
  return new Promise(res => {
    const u = new SpeechSynthesisUtterance(text), v = pickVoice();
    u.lang = v ? v.lang.replace('_', '-') : 'en-US';
    if (v) u.voice = v;
    u.rate = slow ? 0.4 : 0.9; // 0.65では、実機でふつうとの差が分かりにくかった
    let timer = null;
    const me = {u, finish: r => { if (now === me) now = null; clearTimeout(timer); res(r); }};
    now = me;
    u.onstart = () => clearTimeout(timer);
    u.onend = () => me.finish('ended');
    u.onerror = e => me.finish(e.error === 'canceled' || e.error === 'interrupted' ? 'stopped' : 'failed');
    timer = setTimeout(() => { me.finish('failed'); synth.cancel(); }, 4000); // 4秒たっても鳴り始めなければ失敗とする
    synth.speak(u);
  });
}
globalThis.document?.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
