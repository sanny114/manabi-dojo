// テスト用の「Supabase のふりをするサーバー」（かんじ道場のテストで使っているものがもと）。ブラウザから Supabase への通信を横取りして、メモリ上の表で答える。
// 本番と同じように「自分（owner）の行しか見えない・書けない」ようにしてある。
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');

export class FakeSupabase {
  constructor() {
    this.users = [];          // {id, email, password}
    this.db = {kids: [], kid_state: [], activity_log: [], study_log: []};
    this.down = false;        // true のあいだは通信できない（機内モード）
    this.dropActivityResponse = 0; // activity_log を保存したあと、返事を届けない回数
    this.dropStudyResponse = 0;    // study_log を保存したあと、返事を届けない回数
    this.dropStateResponse = 0;    // kid_state を書きかえたあと、返事を届けない回数
    this.requests = [];
  }
  // 子どもと、そのまとめを用意する（かんじ道場で使ってきた記録のつもり）
  addKid(email, name, state = {}, sort = 0) {
    const owner = this.userOf(email).id, id = crypto.randomUUID();
    this.db.kids.push({id, owner, name, color: '#ff5d73', sort});
    this.db.kid_state.push({kid_id: id, owner, srs: {}, passed: {}, chars: ['fude'], days: {}, correct: 0, settings: {}, client_ts: 1000, ...structuredClone(state)});
    return id;
  }
  state(kidId) { return this.db.kid_state.find(r => r.kid_id === kidId); }
  // ほかの端末（かんじ道場）が、まとめを丸ごと送り直したつもり
  otherDevice(kidId, change) { const r = this.state(kidId); change(r); r.client_ts = Math.max(Date.now(), r.client_ts + 1); }
  // 読む以外の通信（どの表に書こうとしたか）
  writes(table) { return this.requests.filter(r => !/^(GET|HEAD) /.test(r) && r.includes('/rest/v1/' + (table || ''))); }
  addUser(email, password) {
    const u = {id: crypto.randomUUID(), email, password};
    this.users.push(u);
    return u;
  }
  userOf(email) { return this.users.find(u => u.email === email); }
  rows(table, email) { const u = this.userOf(email); return this.db[table].filter(r => r.owner === u.id); }

  session(u) {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = `${b64({alg: 'HS256', typ: 'JWT'})}.${b64({sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', exp})}.sig`;
    return {
      access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r-' + u.id,
      user: {id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: new Date().toISOString(), app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString()},
    };
  }

  async install(page) {
    await page.route(/supabase\.co\//, route => this.handle(route));
  }

  async handle(route) {
    const req = route.request();
    const url = new URL(req.url());
    this.requests.push(`${req.method()} ${url.pathname}${url.search}`);
    if (this.down) return route.abort('internetdisconnected');
    const json = (status, body) => route.fulfill({status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body)});
    const body = () => { try { return JSON.parse(req.postData() || 'null'); } catch (e) { return null; } };
    const p = url.pathname;

    // ---- Auth ----
    if (p === '/auth/v1/token') {
      const b = body();
      if (url.searchParams.get('grant_type') === 'refresh_token') {
        const u = this.users.find(x => 'r-' + x.id === b.refresh_token);
        return u ? json(200, this.session(u)) : json(400, {code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token'});
      }
      const u = this.users.find(x => x.email === b.email && x.password === b.password);
      return u ? json(200, this.session(u)) : json(400, {code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials'});
    }
    if (p === '/auth/v1/signup') {
      const b = body();
      if (this.userOf(b.email)) return json(422, {code: 422, error_code: 'user_already_exists', msg: 'User already registered'});
      return json(200, this.session(this.addUser(b.email, b.password)));
    }
    if (p === '/auth/v1/logout') return route.fulfill({status: 204, body: ''});
    if (p === '/auth/v1/user') {
      const u = this.authUser(req);
      return u ? json(200, this.session(u).user) : json(401, {code: 401, msg: 'unauthorized'});
    }

    // ---- REST（PostgREST のふり）----
    const m = p.match(/^\/rest\/v1\/(\w+)$/);
    if (!m || !this.db[m[1]]) return json(404, {message: 'not found: ' + p});
    const table = m[1], u = this.authUser(req);
    if (!u) return json(401, {code: '42501', message: 'not logged in'});
    const deny = () => json(403, {code: '42501', message: `new row violates row-level security policy for table "${table}"`});

    if (req.method() === 'GET' || req.method() === 'HEAD') {
      let rows = this.db[table].filter(r => r.owner === u.id);
      const get = (r, k) => { const [col, key] = k.split('->>'); return key ? r[col]?.[key] : r[k]; }; // data->>first のような、中身での絞りこみ
      for (const [k, v] of url.searchParams) {
        if (k === 'select') continue;
        const inm = v.match(/^in\.\((.*)\)$/);
        if (inm) { const set = new Set(inm[1].split(',').map(s => s.replace(/^"|"$/g, ''))); rows = rows.filter(r => set.has(String(get(r, k)))); }
        const eq = v.match(/^eq\.(.*)$/);
        if (eq) rows = rows.filter(r => String(get(r, k)) === eq[1]);
        const gt = v.match(/^gt\.(\d+)$/);
        if (gt) rows = rows.filter(r => Number(r[k]) > Number(gt[1]));
        const time = v.match(/^(gte|lt)\.(.*)$/);
        if (time) rows = rows.filter(r => (Date.parse(r[k]) >= Date.parse(time[2])) === (time[1] === 'gte'));
      }
      if (req.method() === 'HEAD') return route.fulfill({status: 200, headers: {'content-range': `*/${rows.length}`, 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range'}, body: ''}); // 数だけ
      const by = url.searchParams.get('order')?.split('.')[0];
      if (by) rows = [...rows].sort((x, y) => x[by] < y[by] ? -1 : x[by] > y[by] ? 1 : 0);
      const off = Number(url.searchParams.get('offset') || 0), lim = url.searchParams.get('limit');
      rows = rows.slice(off, lim === null ? undefined : off + Number(lim));
      const cols = (url.searchParams.get('select') || '*').split(',');
      return json(200, rows.map(r => cols[0] === '*' ? r : Object.fromEntries(cols.map(c => [c, r[c]]))));
    }
    if (req.method() === 'POST') {
      const prefer = req.headers()['prefer'] || '';
      const keys = (url.searchParams.get('on_conflict') || 'id').split(','), same = (r, row) => keys.every(k => r[k] === row[k]);
      if (table === 'study_log' && !prefer.includes('ignore-duplicates')) return deny(); // 書きかえはできない表
      const list = [].concat(body() || []);
      const ownsKid = id => this.db.kids.some(k => k.id === id && k.owner === u.id);
      for (const row of list) {
        if (table !== 'kids' && !ownsKid(row.kid_id)) return deny();
        const old = this.db[table].find(r => same(r, row));
        if (old && old.owner !== u.id) return deny();
      }
      for (const row of list) {
        const old = this.db[table].find(r => same(r, row));
        if (old) { if (!prefer.includes('ignore-duplicates')) Object.assign(old, row); }
        else this.db[table].push({...row, owner: u.id, ...(table === 'activity_log' ? {id: this.db[table].length + 1} : table === 'study_log' ? {seq: this.db[table].length + 1} : {})});
      }
      if (table === 'activity_log' && this.dropActivityResponse > 0) { this.dropActivityResponse--; return route.abort('connectionreset'); }
      if (table === 'study_log' && this.dropStudyResponse > 0) { this.dropStudyResponse--; return route.abort('connectionreset'); }
      return route.fulfill({status: 201, body: ''});
    }
    if (req.method() === 'PATCH') {
      if (table !== 'kid_state') return deny(); // まなび道場が書きかえてよいのは、まとめだけ
      let rows = this.db[table].filter(r => r.owner === u.id);
      for (const [k, v] of url.searchParams) { const eq = v.match(/^eq\.(.*)$/); if (eq && k !== 'select') rows = rows.filter(r => String(r[k]) === eq[1]); }
      for (const r of rows) Object.assign(r, body());
      if (this.dropStateResponse > 0 && rows.length) { this.dropStateResponse--; return route.abort('connectionreset'); }
      const cols = (url.searchParams.get('select') || '*').split(',');
      return json(200, rows.map(r => cols[0] === '*' ? r : Object.fromEntries(cols.map(c => [c, r[c]]))));
    }
    return json(405, {message: 'method not allowed'});
  }

  authUser(req) {
    const a = req.headers()['authorization'] || '';
    const t = a.replace(/^Bearer /, '').split('.')[1];
    if (!t) return null;
    try { const c = JSON.parse(Buffer.from(t, 'base64url').toString()); return this.users.find(u => u.id === c.sub) || null; } catch (e) { return null; }
  }
}
