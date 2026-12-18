# GOLD MARKET

Telegram-only demo bot for Standoff 2 themed package catalog.

## Current bot

- Bot: https://t.me/goldshopso2bbot
- Cloudflare Worker webhook and D1 storage
- Inline Telegram buttons for catalog, cart, demo requests and order history
- Admin menu inside Telegram, restricted by `TELEGRAM_ADMIN_ID`
- No Telegram Mini App, no web checkout, no payment processing, no game-account access or Gold transfer

## Commands

- `/start` — main menu
- `/catalog` — demo catalog
- `/cart` — cart
- `/orders` — user's demo requests
- `/admin` — admin panel (owner only)
- `/id` — show Telegram numeric ID

## Cloudflare Worker secrets

Keep these secrets configured on the Worker:

- `BOT_TOKEN` — Telegram bot token
- `TELEGRAM_WEBHOOK_SECRET` — webhook verification secret
- `TELEGRAM_ADMIN_ID` — owner's numeric Telegram ID (get it by sending `/id` to the bot)

D1 binding:

- Binding: `DB`
- Database: `gold-market-db`

The Worker stores demo requests in `demo_orders` and carts in `bot_carts`. Existing website-created demo records remain in the admin list; old records have no Telegram owner ID and therefore do not appear in any user's personal history.

## Enable the bot webhook

After deploying the Worker and confirming the secrets are present, open:

`https://gold-market-api.ikoryabochkin.workers.dev/telegram/setup`

Then open the bot and send `/start`.

## Demo-only limitation

This project is a user-interface and database demo. It does not accept money, process payments, sell or transfer game currency, request game credentials, or connect to game accounts. Gold amounts are illustrative only.
