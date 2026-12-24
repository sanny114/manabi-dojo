// 記録の保存場所（IndexedDB）。画面から直接さわらず、profiles.js・records.js・backup.js を通して使う。
// 同じアドレスにあるほかのアプリ（かんじ道場など）の保存データには、いっさい触れない。
const NAME = 'manabi-dojo', DB_VERSION = 1;

let opening = null;
function open() {
  opening ||= new Promise((res, rej) => {
    const r = indexedDB.open(NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      db.createObjectStore('profiles', {keyPath: 'profileId'});
      db.createObjectStore('sessions', {keyPath: 'sessionId'}).createIndex('profileId', 'profileId');
      const at = db.createObjectStore('attempts', {keyPath: 'attemptId'});
      at.createIndex('profileId', 'profileId');
      at.createIndex('sessionId', 'sessionId');
      db.createObjectStore('mastery', {keyPath: ['profileId', 'subjectId', 'conceptId', 'skill']}).createIndex('profileId', 'profileId');
      db.createObjectStore('meta', {keyPath: 'key'});
    };
    r.onsuccess = () => {
      const db = r.result;
      db.onversionchange = () => { db.close(); opening = null; };
      db.onclose = () => { opening = null; };
      res(db);
    };
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('ほかの画面でアプリが開いています'));
  }).catch(e => { opening = null; throw e; });
  return opening;
}

export const wait = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

// 1まとまりの読み書き。fn の途中で失敗したら、そのまとまりの書きこみは全部なかったことになる
export async function tx(stores, mode, fn) {
  let t;
  for (let again = false; !t; again = true) {
    const db = await open();
    // 裏に回っているあいだに接続が切れることがあるので、1回だけ開き直す
    try { t = db.transaction(stores, mode); } catch (e) { opening = null; if (again) throw e; }
  }
  const done = new Promise((res, rej) => { t.oncomplete = res; t.onabort = () => rej(t.error || new Error('保存が中断されました')); });
  done.catch(() => {});
  try {
    const out = await fn(t);
    await done;
    return out;
  } catch (e) {
    try { t.abort(); } catch (_) {}
    if (e && (e.name === 'UnknownError' || e.name === 'InvalidStateError')) opening = null;
    throw e;
  }
}

// アプリ全体の小さな設定（最後に書き出した日など）
export const getMeta = async key => (await tx(['meta'], 'readonly', t => wait(t.objectStore('meta').get(key))))?.value;
export const setMeta = (key, value) => tx(['meta'], 'readwrite', t => wait(t.objectStore('meta').put({key, value})));
