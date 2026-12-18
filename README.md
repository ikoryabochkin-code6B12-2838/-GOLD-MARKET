# GOLD MARKET

Telegram Mini App demonstration storefront concept for Standoff 2.

## Current version

- Responsive dark interface with gold accents
- Demo catalog with four sample package sizes
- Cart quantity controls
- Demo storefront hosted directly on a Cloudflare Worker
- Test orders sent to the same Worker and stored in D1
- Telegram Web App SDK initialization when opened inside Telegram

## Live demo

- Storefront: https://gold-market-api.ikoryabochkin.workers.dev
- API health endpoint: https://gold-market-api.ikoryabochkin.workers.dev/api/health

## Demo API

The demo API is deployed as a Cloudflare Worker:

- Health check: `https://gold-market-api.ikoryabochkin.workers.dev/api/health`
- Create test order: `POST https://gold-market-api.ikoryabochkin.workers.dev/api/orders`

The D1 database is `gold-market-db`, bound to the Worker as `DB`. The table `demo_orders` stores only a generated test-order ID, package quantities, total illustrative Gold amount, test status, and timestamp.

To create a test order, send JSON such as:

```json
{
  "items": [
    { "amount": 500, "quantity": 1 },
    { "amount": 1000, "quantity": 2 }
  ]
}
```

Only the demo package amounts 100, 500, 1000, and 2500 are accepted. This API has no payment, transfer, account-login, or real-currency functionality.

## Important

This repository is a **demo project only**. It does not process payments, sell or transfer game currency, collect account credentials, or connect to a game account. Product amounts and order statuses are illustrative.

Before any real commercial activity, confirm that the proposed activity is permitted by the game's current terms and use an appropriate payment provider with responsible adult oversight.

## Run locally

Open `index.html` in a browser. The demo checkout calls the deployed API, so an internet connection is required to save test orders.

## Development

- Frontend: `index.html`, `style.css`, `app.js`
- Worker source: `worker/index.js`
- Worker config: `wrangler.toml`

Never commit bot tokens, API keys, payment credentials, or other secrets to this repository.
