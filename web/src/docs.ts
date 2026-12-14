// Documentation screen. Content lives here as data; the renderer is at the bottom.
// Loaded before app.ts; everything below is only called after the app has started.
interface DocSec { id: string; g: string; t: string; d: string; h: () => string }

const dtab = (head: string[], rows: string[][]) =>
  `<div class="dtw"><table class="dt2"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const dco = (t: string) => `<div class="dco">${t}</div>`;
const dnote = (t: string) => `<div class="dnote">${t}</div>`;
const dstep = (items: string[][]) => `<ol class="dsteps">${items.map(i => `<li><b>${i[0]}</b><span>${i[1]}</span></li>`).join('')}</ol>`;

function docsList(): DocSec[] {
  const C: any = (window as any).HEARTH_CONFIG || {};
  const EXPL = C.EXPLORER || 'https://onyx.testnets.gno.land';
  const GHB = C.GITHUB || 'https://github.com/devshaydez/hearth';
  const RPATH = C.VAULT_PATH || 'gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault2';
  return [
    { id: 'overview', g: 'Start here', t: 'Overview', d: 'What Hearth is and why it exists.', h: () => `
      <p class="dlead">Hearth is a vault on Gno.land. You deposit GNS and it stays staked in GnoSwap’s governance staker. Only the yield it earns is spendable. Standing orders pay that yield out on a schedule, to anyone you choose, without you touching it again.</p>
      <h3>The problem</h3>
      <p>Staking earns, but spending from it means unstaking, waiting out the lockup, then re-staking. Most people end up either leaving the stake alone and paying bills by hand, or eating into principal.</p>
      <h3>What Hearth does instead</h3>
      <ul class="dul">
        <li><b>Principal and yield are separate ledgers.</b> A payment comes from yield unless you explicitly allow capital for that one order.</li>
        <li><b>Orders are rules, not promises.</b> Fixed amounts or a percentage of new yield, daily, weekly, monthly or any period down to a second.</li>
        <li><b>The contract enforces the limits.</b> A mandate lets Guard pull your stake out if GnoSwap changes the terms you agreed to.</li>
        <li><b>Nobody has to be trusted.</b> The keeper that starts payout runs has no special power. Anyone can start one.</li>
      </ul>
      <h3>Where to go next</h3>
      <p><a href="#docs/quickstart">Quickstart</a> takes about five minutes. <a href="#docs/concepts">Concepts</a> explains the model. <a href="#docs/contract">Contract reference</a> lists every function.</p>` },

    { id: 'quickstart', g: 'Start here', t: 'Quickstart', d: 'From a fresh wallet to a first payout.', h: () => `
      <p class="dlead">You need the Adena wallet, a little GNOT for transaction fees and some GNS to deposit.</p>
      ${dstep([
        ['Connect your wallet', 'Open the app and press Connect wallet. If the network is missing, Hearth offers to add it to Adena for you.'],
        ['Get GNOT and GNS', 'Fees are paid in GNOT. On the testnet, the faucet gives GNOT, and GNS comes from GnoSwap. Deposits are in GNS.'],
        ['Deposit', 'Position → Deposit. Choose how much to stake and how much to keep liquid as a reserve. The first deposit asks you to approve GNS once.'],
        ['Add a payee', 'Payees → Add payee. Share the invite link. The payee opens it and accepts with their own wallet. Nothing can be sent to someone who has not accepted.'],
        ['Create a standing order', 'Orders → Add order. Pick the payee, an amount (fixed or a percentage of new yield) and how often. Funding defaults to yield only.'],
        ['Let it run', 'The keeper collects yield and runs payouts on a schedule. You can also press <b>Run payouts now</b>. Every result lands in Activity with its transaction hash.']
      ])}
      ${dnote('A payout run needs at least 30 seconds between runs for the same account. If you press it twice quickly, the second press waits.')}` },

    { id: 'concepts', g: 'Start here', t: 'Concepts', d: 'The ideas the whole app is built on.', h: () => `
      <h3>Staked principal</h3>
      <p>GNS you deposit goes into GnoSwap’s governance staker through the vault. It earns a share of GnoSwap protocol fees. Hearth never lets a payment touch this unless you allow it.</p>
      <h3>Yield</h3>
      <p>Fees collected from the staker, held per token (for example GNS and wugnot) and tracked as <i>available</i>, <i>spent</i> and <i>earned</i>. Yield is bursty: it depends on trading volume on GnoSwap, so there are quiet periods.</p>
      <h3>Reserve</h3>
      <p>Liquid GNS kept in the vault beside the stake. It can be withdrawn at once, moved into the stake, or used to top up orders that you allow to use capital.</p>
      <h3>Standing orders</h3>
      <p>Up to ten per vault. Each has a payee, a token, an amount, a period and a funding rule.</p>
      ${dtab(['Setting', 'Options', 'Meaning'], [
        ['Amount', 'Fixed or percent', 'A fixed number of tokens each period, or a percentage of the yield that arrived since the last payment.'],
        ['Funding', 'Yield only, or yield then capital', 'With capital allowed, shortfalls are covered from the reserve, up to a cap per period.'],
        ['Cap per period', 'GNS', 'Most capital this order may use each period.'],
        ['Reserve floor', 'GNS', 'The reserve never drops below this because of an order.']
      ])}
      <h3>Arrears</h3>
      <p>When yield is short, the payee gets a partial payment and the vault records what is still owed. It catches up when yield arrives. The Activity feed labels these as partial, with the amount owed.</p>
      <h3>The keeper</h3>
      <p>A small service that calls <code>Harvest</code> and then <code>Tick</code> on a schedule and sends Telegram alerts. It holds a gas-only wallet. If it is stopped or compromised, no rule can be broken: payments are late, not lost, and anyone can run the same calls.</p>
      <h3>Mandate and Guard</h3>
      <p>Your mandate is a set of limits. <code>Guard</code> is a public function that compares them with GnoSwap’s live settings and acts if a limit is crossed. See <a href="#docs/mandate">Mandate and Guard</a>.</p>` },

    { id: 'deposit', g: 'Guides', t: 'Deposit and withdraw', d: 'Putting GNS in and getting it back.', h: () => `
      <h3>Deposit</h3>
      <p>Position → Deposit. Enter the amount to stake and the amount to keep as reserve. The vault pulls GNS from your wallet (after a one-time approval), stakes the staked part with GnoSwap and records the rest as reserve.</p>
      <h3>Move between stake and reserve</h3>
      <ul class="dul">
        <li><b>Reserve to stake</b> (<code>MoveFromReserve</code>) is immediate.</li>
        <li><b>Stake to reserve</b> (<code>MoveToReserve</code>) unstakes. GnoSwap’s lockup applies, then you claim.</li>
      </ul>
      <h3>Withdraw</h3>
      <ul class="dul">
        <li><b>Reserve</b> comes out at once with <code>ReserveWithdraw</code>.</li>
        <li><b>Staked GNS</b>: <code>RequestWithdraw</code> starts the unstake. GnoSwap’s lockup is currently 7 days and the vault reads the live value. After it, <code>ClaimWithdraw</code> returns the GNS to your wallet.</li>
      </ul>
      ${dnote('Withdrawing stake lowers what you earn, so it is always an explicit step and never a side effect of a payment.')}` },

    { id: 'payees', g: 'Guides', t: 'Payees', d: 'Who you can pay, and how they accept.', h: () => `
      <p>A payee is any Gno address, optionally with a label. Hearth requires consent: a payee must accept before an order can be created for them.</p>
      ${dstep([
        ['Propose', 'You add the payee’s address (or <code>@username</code>) and a label.'],
        ['Share the invite', 'Copy the invite link and send it. It opens the app on the Accept screen.'],
        ['Accept', 'The payee connects their own wallet and accepts. Until then the payee shows as Pending.'],
        ['Order', 'Once accepted, they appear in the order form.']
      ])}
      <p>Payees can decline or remove themselves at any time, and you can rename or remove a payee. Removing a payee does not delete past payments from Activity.</p>
      <p>An address you control (your own second wallet, for example) works as a payee too.</p>` },

    { id: 'orders', g: 'Guides', t: 'Standing orders', d: 'Fixed and percent orders, funding and limits.', h: () => `
      <h3>Create</h3>
      <p>Orders → Add order. Choose:</p>
      ${dtab(['Field', 'Notes'], [
        ['Payee', 'Must have accepted.'],
        ['Token', 'The yield token to pay (GNS, wugnot).'],
        ['Kind', 'Fixed amount, or percent of new yield (1–100%).'],
        ['Period', 'Any length from one second up. Daily, weekly and monthly are presets.'],
        ['Funding', 'Yield only, or yield then capital with a cap per period and a reserve floor.']
      ])}
      <h3>Manage</h3>
      <p><b>Pause</b> keeps an order but skips it. <b>Resume</b> brings it back. <b>Edit</b> changes amount, period or funding. <b>Cancel</b> ends it; cancelled orders move to a collapsed list.</p>
      <h3>How a payout is decided</h3>
      <ul class="dul">
        <li>An order is due when its next-due time has passed.</li>
        <li>The vault pays from yield. If funding allows capital, it tops up from the reserve within the cap and floor.</li>
        <li>If there is not enough, the payee gets what is available, the rest is recorded as arrears and the order is marked partial or failed with the reason.</li>
        <li>Every outcome is written to the on-chain Feed.</li>
      </ul>
      <h3>Run payouts now</h3>
      <p>Anyone can start a run. The button sends <code>Harvest</code> and <code>Tick</code>. If nothing was due and no new yield arrived, nothing is recorded, and the app tells you so.</p>` },

    { id: 'mandate', g: 'Guides', t: 'Mandate and Guard', d: 'Limits that the contract enforces for you.', h: () => `
      <p>Your mandate sets conditions under which you want out. <code>Guard(owner)</code> is callable by anyone. It checks GnoSwap’s live settings and the vault’s own health against your mandate, and if a rule is crossed it acts for you.</p>
      ${dtab(['Rule', 'Triggers when', 'Action'], [
        ['Maximum lockup', 'GnoSwap’s unstake lockup rises above your limit', 'Exit if you turned that on, otherwise deposits pause or an alert is raised'],
        ['Stall window', 'No yield has arrived for longer than your window', 'Exit if you turned that on, otherwise an alert is raised']
      ])}
      <p>An exit unstakes your stake, which returns to you after GnoSwap’s lockup, and pauses your active orders. Guard cannot send your funds to anyone else.</p>
      <h3>Break-glass</h3>
      <p>If you think your wallet key is compromised, a second factor lets you freeze the account from a fresh wallet: <code>SetBreakGlass</code> (once, with a secret’s hash), then <code>PanicCommit</code> and, after 10 seconds, <code>PanicReveal</code>. Orders cancel, the reserve goes to the destination you committed, and the stake unstakes to the same destination. See the repo’s BREAKGLASS guide for the exact steps.</p>` },

    { id: 'alerts', g: 'Guides', t: 'Telegram alerts', d: 'Get told when money moves.', h: () => `
      <p>Settings → Telegram. Press Connect Telegram, open the bot and press Start. Alerts are sent to your private chat with the Hearth bot.</p>
      ${dtab(['Alert', 'When'], [
        ['Paid', 'An order paid in full'],
        ['Paid in part', 'Yield was short; the shortfall is recorded'],
        ['Failed', 'An order could not be paid, with the reason'],
        ['Guard triggered', 'A mandate rule acted for you'],
      ])}
      <p>Alerts come from the on-chain Feed, so they match what the contract recorded. You can disconnect at any time.</p>` },

    { id: 'contract', g: 'Reference', t: 'Contract reference', d: 'Every public function of the vault.', h: () => `
      <p>Realm <code>${RPATH}</code>. Amounts are integers in 6-decimal units (1 GNS = 1,000,000).</p>
      <h3>Write functions</h3>
      ${dtab(['Function', 'Arguments', 'What it does'], [
        ['Deposit', 'amount, reserve', 'Pull GNS, stake it and keep <i>reserve</i> liquid'],
        ['Harvest', '–', 'Collect staking rewards into the yield ledger. Anyone can call it'],
        ['AddOrder', 'payee, token, kind, amount, periodSecs, funding, capCap, reserveFloor', 'Create an order (max 10)'],
        ['EditOrder', 'id + same as AddOrder', 'Change an order'],
        ['PauseOrder / ResumeOrder / CancelOrder', 'id', 'Pause, resume or end an order'],
        ['Tick', 'owner', 'Pay everything due for that owner. Min 30 seconds between calls per owner'],
        ['SetMandate', 'maxLockupSecs, exitOnLockup, stallWindowSecs, exitOnStall', 'Set your limits'],
        ['Guard', 'owner', 'Apply the owner’s mandate. Anyone can call it'],
        ['MoveFromReserve / MoveToReserve', 'amount', 'Shift GNS between reserve and stake'],
        ['ReserveWithdraw', 'amount', 'Take liquid reserve back'],
        ['RequestWithdraw / ClaimWithdraw', 'amount / –', 'Unstake, then claim after the lockup'],
        ['SetBreakGlass / PanicCommit / PanicReveal / ClaimBreakGlass', 'see guide', 'Second-factor emergency exit']
      ])}
      <h3>Read functions</h3>
      ${dtab(['Function', 'Returns'], [
        ['Position(owner)', 'Account line plus a yield line per token and an order line per order'],
        ['Info()', 'totalStaked, accounts, harvests, payments, lastTick, lockupSecs, halted, auditOK'],
        ['Feed(owner, limit)', 'Recent events: time, kind, owner, id, amount, token, extra'],
        ['Audit()', 'Whether vault balances match the ledgers'],
        ['Owners()', 'Accounts that have deposited']
      ])}
      <p>The app reads these with plain <code>vm/qrender</code> and <code>vm/qeval</code> queries. No indexer is required.</p>` },

    { id: 'deployments', g: 'Reference', t: 'Deployments', d: 'Where everything lives.', h: () => `
      ${dtab(['Package', 'Path'], [
        ['Vault', 'r/…/hearth_vault2'], ['Payees', 'r/…/hearth_payees2'], ['Status', 'r/…/hearth_status2'], ['Usernames', 'r/…/hearth_names'], ['Guard', 'r/…/hearth_guard'], ['Accounting', 'p/…/hearthacct'], ['Rules', 'p/…/hearthrules']
      ])}
      <p>All under <code>gno.land/…/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/</code>. The vault address is <code>g13p5u78lrgu09m9g5p66rhv0r3y2skar63nhpc9</code> on any network where the vault path is the same.</p>
      <p><a href="${EXPL}/${RPATH.replace('gno.land/', '')}" target="_blank" rel="noopener">Open the vault on the explorer ↗</a> · <a href="${GHB}/blob/main/DEPLOYMENTS.md" target="_blank" rel="noopener">Deploy transactions and measured gas ↗</a></p>
      <p>The Settings screen switches the app between networks. The choice is remembered.</p>` },

    { id: 'errors', g: 'Reference', t: 'Errors', d: 'What a refusal means and what to do.', h: () => `
      ${dtab(['Message', 'Meaning', 'Fix'], [
        ['payee has not accepted', 'The payee has not accepted the invite', 'Ask them to open the invite link'],
        ['percent above 100%', 'A percent order cannot exceed 100% of new yield', 'Use 100 or less'],
        ['ticked too recently', 'A payout run for this owner happened under 30 seconds ago', 'Wait and try again'],
        ['too many orders', 'The vault allows 10 orders per owner', 'Cancel one'],
        ['capital funding needs GNS and a cap', 'Capital funding is only for GNS and needs a cap', 'Set token to GNS and a cap'],
        ['deposits are paused by a safety rule', 'Guard paused deposits', 'Review your mandate'],
        ['lockup has not finished', 'The unstake lockup is still running', 'Claim after it ends'],
        ['nothing to claim', 'No finished withdrawal', 'Request a withdrawal first'],
        ['account is frozen by break-glass', 'Break-glass was used', 'The account only pays out to its destination'],
        ['unknown owner', 'No deposit exists for that address', 'Check the connected account']
      ])}` },

    { id: 'security', g: 'Reference', t: 'Trust model', d: 'What each part can and cannot do.', h: () => `
      ${dtab(['Part', 'Can', 'Cannot'], [
        ['You (owner)', 'Deposit, withdraw, set orders and mandate', 'Spend the stake through an order unless you allow capital'],
        ['Keeper', 'Start Harvest and Tick', 'Move funds anywhere, change an order, skip a rule'],
        ['Anyone', 'Start a run or call Guard', 'Do anything the owner’s rules do not already permit'],
        ['Payee', 'Receive paid amounts, decline or leave', 'Change an order or pull funds'],
        ['Guard', 'Pause deposits, pause orders, start an exit', 'Send funds to anyone but you']
      ])}
      <p>Everything is open source under MIT: <a href="${GHB}" target="_blank" rel="noopener">GitHub ↗</a>. Contract source is also readable on the explorer. Every payment has a transaction hash you can look up.</p>` },

    { id: 'faq', g: 'Reference', t: 'FAQ', d: 'Short answers.', h: () => `
      <div class="faq">${[
        ['Where does yield come from?', 'GnoSwap protocol fees paid to governance stakers. More trading means more yield.'],
        ['What if there is no yield?', 'Orders pay late or in part. The shortfall is remembered and caught up later.'],
        ['Can the keeper take my money?', 'No. It only starts runs, and anyone can start one.'],
        ['Can I use it with my own second wallet?', 'Yes. Add it as a payee and accept the invite from that wallet.'],
        ['How long to get my stake back?', 'GnoSwap’s lockup, 7 days at present, then claim.'],
        ['What does it cost?', 'Only network fees. Hearth takes no cut.']
      ].map(x => `<details><summary>${x[0]}</summary><p class="p">${x[1]}</p></details>`).join('')}</div>` }
  ];
}

function dsearch(v: string) {
  v = (v || '').toLowerCase().trim();
  document.querySelectorAll('.dside a.dl2').forEach((a: any) => {
    a.style.display = !v || a.textContent.toLowerCase().includes(v) || (a.dataset.d || '').toLowerCase().includes(v) ? '' : 'none';
  });
  document.querySelectorAll('.dside .dg').forEach((g: any) => {
    let n: any = g.nextElementSibling, any = false;
    while (n && !n.classList.contains('dg')) { if (n.style.display !== 'none') any = true; n = n.nextElementSibling; }
    g.style.display = any ? '' : 'none';
  });
}

function docsPage(id: string): string {
  const L = docsList(), i0 = L.findIndex(x => x.id === id), i = i0 < 0 ? 0 : i0, s = L[i], pv = L[i - 1], nx = L[i + 1];
  let side = '', last = '';
  L.forEach(x => {
    if (x.g !== last) { side += `<div class="dg cap">${x.g}</div>`; last = x.g; }
    side += `<a class="dl2${x.id === s.id ? ' on' : ''}" href="#docs/${x.id}" data-d="${x.d}"${x.id === s.id ? ' aria-current="page"' : ''}>${x.t}</a>`;
  });
  const WALLET = (window as any).S && (window as any).S.w;
  return `<div class="nav"><a class="logo" href="#" data-a="go" data-x="home">${LOGO}Hearth</a><div class="pill"><button data-a="go" data-x="home">Home</button><button class="on" data-a="go" data-x="docs">Docs</button><button data-a="${WALLET ? 'go' : 'connect'}" data-x="position">${WALLET ? 'Open app' : 'Connect wallet'}</button></div><div class="bo"><a class="out" href="${(window as any).HEARTH_CONFIG?.GITHUB || 'https://github.com/devshaydez/hearth'}" target="_blank" rel="noopener">GitHub ↗</a></div></div>
  <div class="dx"><aside class="dside"><input class="in dq" type="search" placeholder="Search docs" aria-label="Search docs" oninput="dsearch(this.value)">${side}</aside>
  <article class="dmain"><div class="cap">${s.g}</div><h1 class="px dh">${s.t}</h1><div class="dbody">${s.h()}</div>
  <div class="dpn">${pv ? `<a class="dpv" href="#docs/${pv.id}"><span>Previous</span>${pv.t}</a>` : '<span></span>'}${nx ? `<a class="dpv nx" href="#docs/${nx.id}"><span>Next</span>${nx.t}</a>` : '<span></span>'}</div></article></div>`;
}
