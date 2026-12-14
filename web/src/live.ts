// Live mode: replaces the simulated wallet, keeper and data with the real chain.
// Loaded after app.js. Nothing here changes markup, styles or copy; it only
// fills the same state object (S) that the prototype already renders from, and
// swaps the simulated actions for real transactions signed in Adena.
// Add ?demo to the address to get the untouched simulation back.
(function () {
  if (!LIVE) return;
  const CF = window.HEARTH_CONFIG || {};
  const C = {
    RPC: CF.RPC || 'https://rpc.onyx.testnets.gno.land:443',
    NET: CF.NET || 'testnet',
    CHAIN_NAME: CF.CHAIN_NAME || 'Gno.land Onyx',
    INDEXER: CF.INDEXER || '',
    KQ: CF.KEEPER_NET ? '&net=' + CF.KEEPER_NET : '',
    CHAIN: CF.CHAIN || 'onyx-1',
    VAULT: CF.VAULT_PATH,
    VAULT_ADDR: CF.VAULT_ADDR,
    PAYEES: CF.PAYEES_PATH,
    NAMES: CF.NAMES_PATH,
    GNS_PKG: 'gno.land/r/gnoswap/gns',
    GNS: 'gno.land/r/gnoswap/gns.GNS',
    WUGNOT: 'gno.land/r/gnoland/wugnot.wugnot',
    KEEPER: CF.KEEPER_URL || '',
    GAS_FEE: 250000,
    GAS: 200000000,
  };
  const U = 1e6, toU = x => Math.round(+x * U);
  const TOK = { GNS: C.GNS, wugnot: C.WUGNOT };
  const tk = p => (/\.GNS$/.test(p) ? 'GNS' : /wugnot$/.test(p) ? 'wugnot' : p);
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };

  VAULT = C.VAULT_ADDR || VAULT;
  S.run = 0;
  S.txs = [];
  S.down = 0;
  S.ld = 0;
  S.last = 0;
  S.vTot = 0;
  S.exL = true;
  S.exS = false;

  check = () => { const ok = !!S.auditOK; return [['All GNS accounted for', ok], ['No one is credited more yield than was earned', ok], ['Yield-only orders never touched the deposit', ok]]; };

  // ---------- remember the session so a refresh feels instant ----------
  const CK = 'hearth.cache.' + C.NET;
  const KEYS = ['st', 'res', 'ex', 'exAt', 'cap', 'guard', 'mlock', 'stall', 'exL', 'exS', 'orders', 'payees', 'feed', 'ticks', 'tot', 'yl', 'bal', 'lastY', 'tg', 'vTot', 'pay', 'last', 'live'];
  const saveCache = () => { const s = {}; KEYS.forEach(k => { s[k] = S[k]; }); store.set(CK, { addr: ALICE, gnot: S.gnot ? 1 : 0, s }); };
  { const c = store.get(CK, null);
    if (store.get('hearth.conn.' + C.NET, 0) && c && c.addr && c.s) { ALICE = c.addr; Object.assign(S, c.s); S.w = 1; S.net = 1; S.gnot = c.gnot !== 0; S.ld = 0; render(); } }

  // ---------- reads (plain JSON-RPC, no library, no key) ----------
  async function qraw(pkg, expr) {
    const res = await fetch(C.RPC, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'abci_query', params: { path: 'vm/qeval', data: btoa(pkg + '.' + expr), height: '0', prove: false } }),
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) throw new Error('rpc http ' + res.status);
    const j = await res.json();
    if (j.error) throw new Error('rpc ' + (j.error.message || ''));
    const b = j.result && j.result.response && j.result.response.ResponseBase;
    if (!b || b.Error) throw new Error('vm ' + String((b && b.Log) || '').slice(0, 160));
    return decodeURIComponent(escape(atob(b.Data || '')));
  }
  async function qstr(pkg, expr) {
    const m = (await qraw(pkg, expr)).match(/"((?:[^"\\]|\\.)*)"/);
    if (!m) throw new Error('unexpected reply');
    return m[1];
  }
  const qint = async (pkg, expr) => { const m = (await qraw(pkg, expr)).match(/\((-?\d+)/); return m ? +m[1] : 0; };

  function parsePos(raw) {
    const z: any = { ownerTick: 0, st: 0, res: 0, ex: 0, exAt: 0, cap: 0, guard: 0, lastY: 0, mlock: 7, stall: 24, exL: true, exS: false, yl: { GNS: 0, wugnot: 0, tUSD: 0 }, earned: 0, orders: [] };
    if (!raw || raw === 'none') return z;
    for (const rec of raw.split(';')) {
      const f = rec.split('|');
      if (f[0] === 'A') z.ownerTick = (+f[11] || 0) * 1000;
      if (f[0] === 'A') {
        z.st = +f[1] / U; z.res = +f[2] / U; z.ex = +f[3] / U; z.exAt = +f[4] * 1000; z.cap = +f[6] / U;
        if (f[9]) z.guard = { t: (+f[11] || 0) * 1000 || now(), txt: /LOCKUP/i.test(f[9]) ? 'GnoSwap’s lockup rose above your limit. Exit started.' : /STALL/i.test(f[9]) ? 'No yield arrived within your window. Exit started.' : 'Safety rule triggered: ' + f[9] + '. Exit started.' };
        z.lastY = (+f[10] || 0) * 1000;
        z.mlock = f[12] > 0 ? +f[12] / 86400 : 7; z.exL = f[13] === '1';
        z.stall = f[14] > 0 ? +f[14] / 3600 : 24; z.exS = f[15] === '1';
      } else if (f[0] === 'Y') {
        const t = tk(f[1]); if (t in z.yl) z.yl[t] = +f[2] / U; if (t === 'GNS') z.earned = +f[4] / U;
      } else if (f[0] === 'O') {
        const pct = f[4] === '1';
        z.orders.push({ id: +f[1], pid: f[2], type: pct ? 'pct' : 'fixed', amt: pct ? +f[5] / 100 : +f[5] / U, tok: tk(f[3]), pm: +f[6] / 60, next: +f[7] * 1000, st: ['Active', 'Paused', 'Cancelled'][+f[8]] || 'Active', arr: +f[9] / U, acc: 0, fund: f[11] === '1' ? 'cap' : 'yield', capAmt: +f[12] / U, floor: +f[13] / U, why: f[14] === 'guard' ? 'Guard' : '' });
      }
    }
    return z;
  }

  const REASON = { INSUFFICIENT_YIELD: 'Not enough yield yet. This order only uses earnings, so it will catch up when more arrives.' };
  function buildFeed(raw) {
    if (!raw) return [];
    const nm = id => { const o = S.orders.find(x => x.id === id); const p = o && S.payees.find(x => x.id === o.pid); return p ? esc(p.name) : o ? sh(o.pid) : 'the payee'; };
    return raw.split(';').map(r => {
      const [at, kind, , id, amt, token, extra] = r.split('|');
      const t = +at * 1000, T = tk(token), a = fmt(+amt / U), o = S.orders.find(x => x.id === +id), e = { t, type: kind, txt: kind, amt: '', tx: '', n: 0 };
      const ex = (extra || '').split(' ');
      if (kind === 'Deposit') { e.txt = `Deposited ${a} GNS` + (+extra ? `, keeping ${fmt(+extra / U)} GNS as reserve.` : '.'); e.amt = a + ' GNS'; }
      else if (kind === 'Harvested') { e.txt = `Harvested ${a} ${T}.`; e.amt = a + ' ' + T; }
      else if (kind === 'Paid') { const cx = +ex[0] / U; Object.assign(e, { txt: `Paid ${nm(+id)} ${a} ${T}` + (cx > 0 ? ` (${fmt(cx)} from your deposit).` : ' (from yield).'), amt: a + ' ' + T, cap: cx > 0, allow: !!o && o.fund === 'cap', ord: +id }); }
      else if (kind === 'Paid in part') { const cx = +ex[0] / U, left = +ex[1] / U; Object.assign(e, { txt: `Paid ${nm(+id)} ${a} ${T} of ${fmt(+amt / U + left)} ${T}. ${fmt(left)} ${T} still owed. Yield was short.` + (cx > 0 ? ` ${fmt(cx)} from your deposit.` : ''), amt: a + ' ' + T, cap: cx > 0, allow: !!o && o.fund === 'cap', ord: +id }); }
      else if (kind === 'Failed') { e.txt = `Not paid to ${nm(+id)}. ` + (REASON[extra] || String(extra || 'The payment failed.').replace(/_/g, ' ').toLowerCase().replace(/^./, c => c.toUpperCase()) + '.'); e.amt = '0 ' + T; Object.assign(e, { allow: !!o && o.fund === 'cap', ord: +id }); }
      else if (kind === 'Guard triggered') { e.txt = 'Safety rule triggered: ' + (extra || 'rule') + '. Exit started.'; }
      else if (kind === 'Withdraw requested') { e.txt = `Withdrawal started. ${a} GNS is in the ${S.live}-day lockup.`; e.amt = a + ' GNS'; }
      else if (kind === 'Withdraw claimed') { e.txt = `Claimed ${a} GNS back to your wallet.` + (+extra ? ` ${fmt(+extra / U)} GNS returned to your reserve.` : ''); e.amt = a + ' GNS'; }
      else if (kind === 'Move to reserve started') { e.txt = `${a} GNS is leaving the stake and will return to your reserve after the lockup.`; e.amt = a + ' GNS'; }
      else if (kind === 'Moved from reserve') { e.txt = `${a} GNS moved from reserve to the stake.`; e.amt = a + ' GNS'; }
      else if (kind === 'Reserve withdrawn') { e.txt = `${a} GNS reserve withdrawn to your wallet.`; e.amt = a + ' GNS'; }
      else if (/^Order /.test(kind)) { e.txt = kind + (o ? ' for ' + nm(+id) : '') + '.'; }
      else if (kind === 'Mandate saved') { e.txt = 'Mandate saved.'; }
      return e;
    });
  }

  let loading = 0, loadingSince = 0;
  async function load() {
    // A read that never answers must not block every later refresh.
    if (loading && Date.now() - loadingSince < 30000) return;
    loading = 1; loadingSince = Date.now();
    try {
      const jobs: any[] = [qstr(C.VAULT, 'Info()')];
      if (S.w) jobs.push(qstr(C.VAULT, `Position("${ALICE}")`), qstr(C.PAYEES, `List("${ALICE}")`).catch(() => null), qstr(C.VAULT, `Feed("${ALICE}", 100)`).catch(() => null), qint(C.GNS_PKG, `BalanceOf("${ALICE}")`).catch(() => null));
      const [info, pos, pay, feed, bal] = await Promise.all(jobs);
      const i = info.split('|');
      S.vTot = +i[0] / U; S.pay = +i[3]; S.last = (+i[4] || 0) * 1000; S.live = (+i[5] || 604800) / 86400; S.halt = i[6] === '1'; S.auditOK = i[7] === '1'; S.down = 0;
      if (S.w) {
        if (C.KEEPER) fetch(C.KEEPER + '/api/status?addr=' + ALICE + C.KQ, { signal: AbortSignal.timeout(8000) }).then(r => r.json()).then(j => { if (j && j.ok && S.tg !== j.linked) { S.tg = j.linked; saveCache(); render(); } }).catch(() => {});
        if (C.KEEPER) fetch(C.KEEPER + '/api/txs?owner=' + ALICE + C.KQ, { signal: AbortSignal.timeout(8000) }).then(r => r.json()).then(j => { const mine = store.get('hearth.mytx.' + C.NET, []); const seen = new Set<string>(); S.txs = [...((j && j.txs) || []), ...mine].filter((x: any) => x.hash && !seen.has(x.hash) && seen.add(x.hash)).sort((a: any, b: any) => b.t - a.t); render(); }).catch(() => { S.txs = store.get('hearth.mytx.' + C.NET, []); });
        const z: any = parsePos(pos);
        if (pay !== null) S.payees = (pay ? pay.split(';') : []).map(r => { const [addr, label, st] = r.split('|'); const at = (store.get('hearth.at', {}))[addr] || null; return { id: addr, name: label || sh(addr), addr, at, st: addr === ALICE ? 'Accepted' : st[0].toUpperCase() + st.slice(1) }; });
        Object.assign(S, { st: z.st, res: z.res, ex: z.ex, exAt: z.exAt, cap: z.cap, guard: z.guard, mlock: z.mlock, stall: z.stall, exL: z.exL, exS: z.exS, orders: z.orders });
        S.lastY = z.lastY || now(); S.ownerTick = z.ownerTick || 0;
        S.yl = z.yl; S.tot = { dep: z.st + z.res + z.ex, wd: 0, earned: z.earned, paid: 0, cp: z.cap };
        if (bal !== null && bal !== undefined) S.bal = bal / U;
        if (feed !== null) S.feed = buildFeed(feed);
        const by = {};
        S.feed.filter(f => f.type === 'Harvested').slice().reverse().forEach(f => { const k = f.txt.match(/Harvested [\d.,]+ (\w+)/); const v = parseFloat(String(f.amt).replace(/,/g, '')); if (!k) return; (by[f.t] = by[f.t] || { GNS: 0, wugnot: 0, tUSD: 0 })[k[1]] = v; });
        S.ticks = Object.keys(by).sort().map(k => by[k]).slice(-24);
        resolveMoved();
        saveCache();
      } else {
        S.feed = [];
      }
    } catch (e) {
      S.down = 1;
      console.warn('Hearth: chain read failed', e);
      // Reads fail now and then (a slow node). Try again shortly instead of staying down.
      setTimeout(() => { loading = 0; load(); }, 5000);
    }
    S.ld = 0;
    loading = 0;
    render();
  }

  // A saved @name that now points to a different address gets flagged.
  async function resolveMoved() {
    if (!C.NAMES) return;
    for (const p of S.payees) {
      if (!p.at || p.moved !== undefined) continue;
      p.moved = false;
      try { const a = await qstr(C.NAMES, `Resolve("${p.at}")`); if (a && a !== p.addr) { p.moved = true; render(); } } catch (e) {}
    }
  }

  // ---------- wallet (Adena) ----------
  const adena = () => window.adena;
  const okRes = r => r && (r.status === 'success' || r.code === 0);
  async function account() {
    const r = await adena().GetAccount();
    if (!okRes(r)) throw new Error((r && r.message) || 'Adena would not share the account');
    return r.data;
  }
  function applyAccount(d) {
    ALICE = d.address;
    S.net = !d.chainId || d.chainId === C.CHAIN ? 1 : 0;
    const m = String(d.coins || '').match(/(\d+)ugnot/);
    S.gnot = m ? +m[1] >= C.GAS_FEE : 0;
  }
  async function connect() {
    if (!adena()) { toast('Adena is not installed. Get it from adena.app, then try again.'); M = null; rM(); return; }
    try {
      const e = await adena().AddEstablish('Hearth');
      if (!okRes(e) && !(e && e.type === 'ALREADY_CONNECTED')) throw new Error((e && e.message) || 'Connection was declined');
      const d = await account();
      applyAccount(d);
      store.set('hearth.conn.' + C.NET, 1);
      S.w = 1; S.ld = 1; M = null; rM();
      if (invite) render(); else if (S.route === 'home') location.hash = 'position'; else render();
      load();
      checkInvite();
    } catch (e) { M = null; rM(); toast(String(e.message || e)); }
  }
  // If the person switched account inside Adena, follow it: show that wallet's data.
  async function syncAccount() {
    if (!S.w || !adena()) return;
    const before = ALICE;
    await refreshAccount();
    if (ALICE !== before) {
      Object.assign(S, { st: 0, res: 0, ex: 0, cap: 0, guard: 0, payees: [], orders: [], feed: [], txs: [], tg: false });
      store.set(CK, null); S.ld = 1; render(); load();
    }
  }
  window.addEventListener('focus', () => { syncAccount(); });
  window.addEventListener('hashchange', () => {
    const m = location.hash.match(/^#accept=(g1[0-9a-z]{38})$/);
    if (m && S.w) { history.replaceState(null, '', location.pathname + '#position'); openInvite(m[1]); }
  });
  async function refreshAccount() {
    if (!S.w || !adena()) return;
    try { applyAccount(await account()); } catch (e) {}
  }
  async function switchNet() {
    try {
      let r = await adena().SwitchNetwork(C.CHAIN);
      if (!okRes(r)) {
        await adena().AddNetwork({ chainId: C.CHAIN, chainName: C.CHAIN_NAME, rpcUrl: C.RPC, indexerUrl: C.INDEXER });
        r = await adena().SwitchNetwork(C.CHAIN);
      }
    } catch (e) { toast('Could not switch network. Switch to ' + C.CHAIN + ' in Adena.'); }
    await refreshAccount();
    M = null; rM(); render();
  }

  // Checked only when signing, so a refresh never pops up Adena by itself.
  async function ensure() {
    try { const d = await account(); applyAccount(d); return true; } catch (e) {}
    try {
      const e2 = await adena().AddEstablish('Hearth');
      if (!okRes(e2) && !(e2 && e2.type === 'ALREADY_CONNECTED')) return false;
      applyAccount(await account()); return true;
    } catch (e) { return false; }
  }

  // One transaction, one or more messages, signed in Adena.
  async function send(title, calls, done?, after?) {
    TM.forEach(clearTimeout);
    M = { k: 'tx', title, s: 0 }; rM();
    try {
      if (!(await ensure())) { M.s = 3; rM(); return; }
      const r = await adena().DoContract({
        messages: calls.map(c => ({ type: '/vm.m_call', value: { caller: ALICE, send: '', pkg_path: c.pkg, func: c.fn, args: c.args.map(String) } })),
        gasFee: C.GAS_FEE, gasWanted: C.GAS,
      });
      if (!okRes(r)) {
        const rej = r && /REJECT/i.test(String(r.type || r.message || ''));
        if (rej) { M.s = 3; rM(); return; }
        M.s = 4; M.msg = /ticked too recently/i.test(String((r && r.message) || '')) ? 'The vault ran moments ago. Wait 30 seconds and press Run payouts now again.' : 'Failed: ' + String((r && r.message) || 'the chain rejected it').slice(0, 160) + ' Nothing was spent except network fees.'; rM(); return;
      }
      M.s = 1; rM();
      M.h = (r.data && (r.data.hash || r.data.txHash)) || '';
      if (M.h) { const mine = store.get('hearth.mytx.' + C.NET, []); mine.unshift({ t: Date.now(), kind: title, hash: M.h, note: 'Signed in your wallet' }); store.set('hearth.mytx.' + C.NET, mine.slice(0, 30)); }
      M.s = 2; rM();
      if (C.KEEPER) setTimeout(() => fetch(C.KEEPER + '/api/notify?addr=' + ALICE + C.KQ, { mode: 'no-cors' }).catch(() => {}), 2500);
      if (done) done();
      // A poll may already be reading; force a fresh read now and again shortly,
      // because the chain can take a moment to show the new state.
      loading = 0; await load();
      setTimeout(() => { loading = 0; load(); }, 4000);
      setTimeout(() => { loading = 0; load(); }, 10000);
      if (after) setTimeout(after, 5000);
    } catch (e) {
      M.s = 4; M.msg = 'Failed: ' + String((e && e.message) || e).slice(0, 160); rM();
    }
  }
  const v = (fn, args) => ({ pkg: C.VAULT, fn, args });
  const py = (fn, args) => ({ pkg: C.PAYEES, fn, args });

  // ---------- actions ----------
  const need = () => { if (!S.w) { M = { k: 'connect' }; rM(); return true; } return false; };
  function liveSubmit() {
    const k = M.k, a = +F.amt;
    if (AM[k]) {
      if (!(a > 0)) return bad('Enter an amount above 0.');
      if (k === 'dep') {
        const r = +F.res || 0;
        if (S.bal && a > S.bal) return bad('That is more than your wallet holds.');
        if (r < 0 || r > a) return bad('The reserve cannot be more than the deposit.');
        return send('Deposit', [{ pkg: C.GNS_PKG, fn: 'Approve', args: [C.VAULT_ADDR, toU(a)] }, v('Deposit', [toU(a), toU(r)])]);
      }
      if (k === 'wd') { if (a > S.st) return bad('That is more than is staked.'); return send('Withdraw', [v('RequestWithdraw', [toU(a)])]); }
      if (k === 'tr') { if (a > S.st) return bad('That is more than is staked.'); return send('Move to reserve', [v('MoveToReserve', [toU(a)])]); }
      if (a > S.res) return bad('That is more than your reserve.');
      return send('Move from reserve', [v('MoveFromReserve', [toU(a)])]);
    }
    if (k === 'pay') {
      const val = F.v.trim();
      let nm = F.name.trim();
      const finish = (ad, at) => {
        if (S.payees.some(p => p.addr === ad)) return bad('This payee is already saved.');
        if (!nm) return bad('Give this address a name.');
        send('Add payee', [py('Propose', [ad, nm])], () => { if (at) { const m = store.get('hearth.at', {}); m[ad] = at; store.set('hearth.at', m); } if (ad !== ALICE) copyLink(true); });
      };
      if (val[0] === '@') {
        const u = val.slice(1).toLowerCase();
        if (!C.NAMES) return bad('Usernames are not available here yet. Paste a g1… address.');
        return qstr(C.NAMES, `Resolve("${u}")`).then(ad => {
          if (!ad) return bad('No one is registered as @' + esc(u) + '.');
          nm = nm || u[0].toUpperCase() + u.slice(1);
          finish(ad, val);
        }).catch(() => bad('Usernames could not be looked up right now. Paste a g1… address.'));
      }
      if (!/^g1[023456789acdefghjklmnpqrstuvwxyz]{38}$/.test(val)) return bad('That is not a valid Gno address. It starts with g1 and has 40 characters.');
      return finish(val, null);
    }
    if (k === 'ord') {
      const n = +F.n;
      if (!F.pid) return bad('Pick a payee first.');
      if (!(a > 0)) return bad('Enter an amount above 0.');
      if (F.type === 'pct' && a > 100) return bad('A percent order can pay at most 100%.');
      if (!(n >= 1)) return bad('Enter a period of at least 1.');
      if (F.fund === 'cap' && !(+F.capAmt > 0)) return bad('Set a cap per period above 0.');
      const p = S.payees.find(x => x.id == F.pid);
      if (!p || (p.st !== 'Accepted' && p.addr !== ALICE)) return bad('This payee has not accepted yet. Orders can start once they accept.');
      const tok = F.type === 'fixed' ? 'GNS' : F.tok;
      if (F.fund === 'cap' && tok !== 'GNS') return bad('Capital can only be used for GNS orders.');
      const secs = Math.round(n * MULT[F.u] * 60), amt = F.type === 'fixed' ? toU(a) : Math.round(a * 100), cap = F.fund === 'cap' ? toU(F.capAmt) : 0, fl = F.fund === 'cap' ? toU(F.floor || 0) : 0;
      const args = [p.addr, TOK[tok], F.type === 'fixed' ? 0 : 1, amt, secs, F.fund === 'cap' ? 1 : 0, cap, fl];
      return M.id ? send('Save order', [v('EditOrder', [M.id, ...args])]) : send('Add order', [v('AddOrder', args)]);
    }
  }

  const inviteLink = () => location.origin + location.pathname + '#accept=' + ALICE;
  function copyLink(added) {
    const t = inviteLink();
    const done = () => toast(added ? 'Payee added. Accept link copied. Send it to them so they can accept.' : 'Accept link copied. Send it to the payee.');
    try { navigator.clipboard.writeText(t).then(done, () => toast('Copy this link and send it to the payee: ' + esc(t))); } catch (e) { toast('Copy this link and send it to the payee: ' + esc(t)); }
  }
  // A payee opens the link, connects their own wallet and answers here.
  async function openInvite(owner) {
    try {
      await syncAccount();
      let raw: string | null = null;
      for (let t = 0; t < 3 && raw === null; t++) {
        try { raw = await qstr(C.PAYEES, `List("${owner}")`); } catch (e) { if (t < 2) await new Promise(r => setTimeout(r, 1500)); }
      }
      if (raw === null) { toast('Could not read this request right now. Check your connection and open the link again.'); return; }
      const rows = raw.split(';').filter(Boolean).map(r => r.split('|'));
      const mine = rows.find(r => r[0] === ALICE);
      if (!mine) { toast('This request is not for the wallet you connected.'); return; }
      if (mine[2] === 'accepted') { toast('You already accepted this request.'); return; }
      M = { k: 'pview', inv: { owner } }; rM();
    } catch (e) { toast('Could not read this request right now.'); }
  }
  const H = {
    pview() { copyLink(false); },
    iacc(x) { const owner = M.inv.owner, yes = x === '1'; send(yes ? 'Accept' : 'Decline', [py(yes ? 'Accept' : 'Decline', [owner])]); },
    connect() { M = { k: 'connect' }; rM(); },
    doconn() { M.s = 1; rM(); connect(); },
    disc() { S.w = 0; S.payees = []; S.orders = []; S.feed = []; S.st = S.res = S.ex = S.cap = 0; S.guard = 0; store.set('hearth.conn.' + C.NET, 0); store.set(CK, null); S.tg = false; location.hash = 'home'; render(); },
    net() { switchNet(); },
    claim() { send('Claim', [v('ClaimWithdraw', [])]); },
    pause(x) { send('Pause order', [v('PauseOrder', [x])]); },
    resume(x) { send('Resume order', [v('ResumeOrder', [x])]); },
    cancel(x) { send('Cancel order', [v('CancelOrder', [x])]); },
    savem() {
      const l = +$('#ml').value, s = +$('#ms').value;
      if (!(l >= 1 && s >= 1)) return;
      send('Save mandate', [v('SetMandate', [Math.round(l * 86400), S.exL, Math.round(s * 3600), S.exS])]);
    },
    run() {
      if (need()) return;
      const wait = Math.ceil(((S.ownerTick || 0) + 35000 - Date.now()) / 1000);
      if (wait > 0 && wait < 40) { toast('The vault ran moments ago. Wait ' + wait + ' seconds and try again.'); return; }
      const before = (S.feed || []).length;
      send('Run the vault', [v('Harvest', []), v('Tick', [ALICE])], null, () => {
        const n = (S.feed || []).length - before;
        toast(n > 0 ? 'Run finished. ' + n + ' new ' + (n === 1 ? 'entry' : 'entries') + ' in Activity.' : 'Run finished. Nothing was due and no new yield had arrived, so there was nothing to record yet.');
      });
    },
    chk() { S.chk = 1; render(); load().then(() => { S.chk = 2; S.chkT = now(); render(); }); },
    pacc(x) {
      const p = S.payees.find(q => q.id == M.id), yes = x === '1';
      if (p.addr !== ALICE) {
        M = { k: 'tx', title: yes ? 'Accept' : 'Decline', s: 4, msg: 'Only the payee can answer this. They open Hearth with their own wallet, or call ' + (yes ? 'Accept' : 'Decline') + ' on the payees contract with your address. Nothing was sent.' };
        rM(); return;
      }
      send(yes ? 'Accept' : 'Decline', [py(yes ? 'Accept' : 'Decline', [ALICE])]);
    },
    rmp(x) {
      const calls = S.orders.filter(o => o.pid == x && o.st !== 'Cancelled').map(o => v('CancelOrder', [o.id]));
      calls.push(py('Remove', [x]));
      send('Remove payee', calls);
    },
    rensave() {
      const nm = F.name.trim();
      if (!nm) { F.err = 'Enter a name.'; rM(); return; }
      const addr = S.payees.find(p => p.id == M.id).addr;
      send('Rename payee', [py('Rename', [addr, nm])]);
    },
    keep(x) { const p = S.payees.find(q => q.id == x), m = store.get('hearth.at', {}); delete m[p.addr]; store.set('hearth.at', m); p.at = null; p.moved = false; render(); },
    auto() { M = null; rM(); location.href = location.pathname + '?demo#home'; },
  };
  const baseAct = act;
  // @ts-ignore: swaps the prototype action handler for the live one
  act = function (a, x) {
    if (a === 'sub') return liveSubmit();
    if (a === 'open' && need()) return;
    if (H[a]) return H[a](x);
    return baseAct(a, x);
  };
  // @ts-ignore: swaps the prototype submit handler for the live one
  submit = liveSubmit;

  // Keep the page in step with the chain.
  setInterval(() => { if (!document.hidden) { refreshAccount(); load(); } }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refreshAccount(); load(); } });
  let invite = null;
  { const m = location.hash.match(/^#accept=(g1[0-9a-z]{38})$/); if (m) { invite = m[1]; history.replaceState(null, '', location.pathname + '#home'); } }
  const checkInvite = () => { if (invite && S.w) { const o = invite; invite = null; openInvite(o); } };
  const wasConnected = store.get('hearth.conn.' + C.NET, 0);
  // Adena injects itself a moment after the page loads, so wait for it
  // before deciding that nobody is connected.
  const waitAdena = async () => { for (let i = 0; i < 30 && !adena(); i++) await new Promise(r => setTimeout(r, 100)); return adena(); };
  const boot = async () => {
    if (wasConnected && (await waitAdena())) {
      // Verify quietly in the background. The page is already showing the saved session.
      try {
        const d = await account();
        const changed = d.address !== ALICE;
        applyAccount(d);
        if (changed) { Object.assign(S, { st: 0, res: 0, ex: 0, cap: 0, orders: [], payees: [], feed: [], guard: 0, tg: false }); }
        S.w = 1; S.ld = changed ? 1 : 0; render();
      } catch (e) { console.warn('Hearth: could not confirm the wallet right now; staying signed in and checking again when you sign', e); }
    }
    load();
    if (invite) { if (S.w) checkInvite(); else { M = { k: 'connect' }; rM(); } }
  };
  boot();
})();
