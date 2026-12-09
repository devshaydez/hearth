# Telegram alerts (per user, private chat)

Each depositor links their own address to the bot and gets only their own
alerts as a direct message. No public channel is needed.

## How it works

1. App button **Connect Telegram** opens `https://t.me/<BOT_USERNAME>?start=<g1 address>`.
2. The user taps Start. Telegram calls our webhook (`api/telegram.ts`), which
   stores address <-> chat in Upstash Redis.
3. The keeper (`api/tick.ts`, or `npm run loop`) calls Harvest and Tick. Every
   event carrying an `owner` is sent only to the chats linked to that owner.
4. `/status` lists what a chat follows. `/stop` removes it.

## Commands

| Command | What it does |
|---|---|
| `/start <address>` | Link this chat to an address |
| `/status`, `/stop` | See or remove links |
| `/position` | Staked, reserve, withdrawing, active orders |
| `/yield` | Spendable yield and paid out so far (as of the last run) |
| `/orders` | Standing orders and next due time |
| `/next` | The next payout |
| `/payout` | Run Tick for your vault now (followed addresses only, once a minute) |

Add an address after a read command to look at another account; all of it is
public chain data. The bot never signs. Deposits, withdrawals and changes to
orders are signed in the Hearth app with the user's own wallet, because a bot
that held keys would be custodial. `/payout` is safe because Tick is
permissionless and the contract enforces every rule.

The read commands call the vault's `Position(owner)` function, so they work
only after the contracts are deployed.

## Setup (all doable from a phone)

1. **Bot.** In Telegram, talk to @BotFather: `/newbot`, pick a name and a
   username. Keep the token private. Never paste it in chat or commit it.
2. **Redis.** Create a free database at upstash.com. Copy the REST URL and
   REST token.
3. **Secrets.** Make two random strings yourself for `TELEGRAM_WEBHOOK_SECRET`
   and `CRON_SECRET` (letters and digits, 20+ chars).
4. **Vercel.** Create a project from the `keeper/` folder. Add these env vars in
   Project Settings: `KEEPER_MNEMONIC` (burner, gas only), `RPC_URL`,
   `VAULT_PATH`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`,
   `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `CRON_SECRET`.
   Deploy.
5. **Webhook.** Open this in a browser once, with your values filled in:
   `https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://<your-app>.vercel.app/api/telegram&secret_token=<WEBHOOK_SECRET>`
   It should answer `"ok":true`.
6. Message your bot `/start <your address>`. You should get "Connected".

## Keeper schedule (free external pinger)

Vercel Hobby cron only runs once a day, so use a free pinger as well:

1. Create an account on cron-job.org (or a similar service that lets you set a
   custom request header).
2. New job: URL `https://<your-app>.vercel.app/api/tick`, method GET, every
   5 to 15 minutes.
3. Add the header `Authorization: Bearer <CRON_SECRET>` (same value as the
   Vercel env var). Keep it private.
4. Run the job once by hand. A `done` response means the keeper ran. A 403
   means the header or secret is wrong.

A slow or missed run only delays a payment and its alert. The contract skips
missed periods and enforces every rule itself.

To run on demand during a demo, trigger the job from the pinger's dashboard.

## Rebuilding the tick function

`keeper/api/tick.js` is a generated single-file bundle (it inlines the gno
client libraries, whose ESM-only dependencies Vercel cannot load otherwise).
After changing anything under `keeper/src`, run `npm run build` in `keeper/`
and commit the new `api/tick.js`. The source is `src/tickRoute.ts`.

## Frontend note

Connect button: `https://t.me/<BOT_USERNAME>?start=<connected wallet address>`.
Show "Connected" state only as a hint (the app cannot read Telegram's state);
the bot replies in Telegram when it works.

## Honest limits

- Anyone can link any address. Alerts only repeat public chain data, so this
  leaks nothing new, but linking is not proof of ownership.
- A bot can only message people who pressed Start.
- Vercel Hobby cron runs once a day. The external pinger above gives faster
  cycles; `npm run loop` on an always-on machine also works.
- Events from actions the owner takes directly (break-glass, deposits) are only
  alerted when seen in a keeper run. Instant owner-action alerts need an indexer
  subscription (planned).
- Telegram is a convenience. The contract enforces every rule whether or not an
  alert arrives.
