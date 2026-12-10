# Production notes

Stack: React or Next.js, TypeScript, Tailwind, Gno JS client for reads, Adena for signing, hosted on Vercel.

## Mapping the prototype
- `src/styles.css` variables become the Tailwind theme (see `tokens/`). Dark mode follows the device.
- Views: Landing, Position, Orders, Mandate, Payees, Activity, Settings. One component each.
- Shared components: Banner, Chip (shape plus word), FigureTile, OrderCard, PayeeCard, FeedRow, Modal (Connect, Deposit, Withdraw, Move, Order, Payee, Transaction), Toast, Skeleton.
- Prototype state (`S`) is replaced by the reads in `chain.ts`. Poll status about every 15 seconds and handle a payment arriving while the page is open.
- Time is shown in the viewer's time zone with the exact time on hover (`<time title>`).

## Telegram
- Read the bot name from `NEXT_PUBLIC_TG_BOT` or `VITE_TG_BOT`. Do not hardcode it.
- Button opens `https://t.me/<bot>?start=<wallet address>` in a new tab. Disabled without a wallet ("Connect your wallet first").
- After the click show only "Opened Telegram. Tap Start there to finish." Never a green Connected tick: the app cannot know if Start was pressed.
- Commands card: /position /yield /orders /next /payout /stop, each with Copy. Footnote: deposits, withdrawals and order changes are confirmed in the app with the wallet.
- Example alerts are labelled and dashed so they never look live. Say "alerts arrive shortly after a payout run", never real-time. Telegram icon only on the button and the card header.

## Rules to keep
No APY, dollar values, price charts, user counts or testimonials. Principal and yield are never summed. Capital use is always labelled "From your deposit". Status is never colour alone. Targets are at least 44 px.
