// 自分の声の録音。音はこの画面のメモリの中だけに置き、保存も送信もしない。dispose() で全部捨てる。
//   onChange({state, sec})：idle（まだ）/ asking（許可を待っている）/ rec（録音中）/ done（聞き返せる）/ playing（再生中）/ denied（マイクが使えない）/ failed（うまくとれなかった）
export const LIMIT = 10; // 録音できる長さ（秒）
const TYPES = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
export const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && globalThis.MediaRecorder);

export function createRecorder(onChange) {
  let alive = true, state = 'idle', sec = 0, stream = null, rec = null, timer = null, url = null, audio = null;
  const set = s => { state = s; if (alive) onChange({state, sec}); };
  const release = () => { clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); stream = null; }; // マイクを放す
  const drop = () => { audio?.pause(); audio = null; if (url) URL.revokeObjectURL(url); url = null; };
  const cancel = () => { if (rec) { rec.discard = true; if (rec.state !== 'inactive') rec.stop(); rec = null; } release(); };
  const hush = () => { if (state === 'playing') { audio.pause(); audio = null; set('done'); } };
  const stop = () => { clearInterval(timer); if (rec && rec.state !== 'inactive') rec.stop(); };
  const hidden = () => { if (!document.hidden) return; hush(); if (state === 'rec') { cancel(); set('idle'); } }; // 別のアプリに移ったら録音をやめる
  document.addEventListener('visibilitychange', hidden);
  return {
    async start() {
      if (state === 'asking' || state === 'rec') return;
      drop(); sec = 0; set('asking');
      let s;
      try { s = await navigator.mediaDevices.getUserMedia({audio: true}); }
      catch (e) { return set('denied'); }
      stream = s;
      if (!alive) return release(); // 許可を待つあいだに画面を離れた
      try {
        const parts = [], mimeType = TYPES.find(t => MediaRecorder.isTypeSupported?.(t)), me = rec = new MediaRecorder(s, mimeType ? {mimeType} : undefined);
        me.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
        me.onstop = () => {
          if (me.discard) return;
          release(); rec = null;
          if (!parts.length) return set('failed');
          url = URL.createObjectURL(new Blob(parts, {type: me.mimeType || mimeType}));
          set('done');
        };
        me.start();
      } catch (e) { console.error(e); cancel(); return set('failed'); }
      set('rec');
      timer = setInterval(() => { sec++; if (sec >= LIMIT) stop(); else set('rec'); }, 1000);
    },
    stop, hush,
    play() {
      if (state !== 'done') return;
      const a = audio = new Audio(url);
      a.onended = () => { if (audio === a) hush(); };
      set('playing');
      a.play().catch(e => { if (audio === a) { console.error(e); audio = null; set('failed'); } });
    },
    dispose() { alive = false; document.removeEventListener('visibilitychange', hidden); cancel(); drop(); },
  };
}
