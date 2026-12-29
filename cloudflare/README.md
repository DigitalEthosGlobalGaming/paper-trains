# Helper for playing with a code

A small Cloudflare Worker that introduces players and gives them Cloudflare's TURN relay. The game works without it, using public relays and direct connections only.

## Setting it up

1. Make a free account at https://dash.cloudflare.com/sign-up.
2. In the dashboard, open **Realtime > TURN Server** and create a TURN key. Keep the **key ID** and the **API token** (shown once). Cloudflare may ask for a payment card first.
3. In this folder, sign in and deploy. It prints the Worker's address, ending in `.workers.dev`.

       npx wrangler login
       npx wrangler deploy

4. Give the Worker the two values. Each command asks you to paste one. Never put them in a file in this repository.

       npx wrangler secret put TURN_KEY_ID
       npx wrangler secret put TURN_KEY_API_TOKEN

5. Put the Worker's address, starting `https://`, in `src/client/net/service.ts`, then commit and push. The address isn't a secret.

## What it costs

As of December 2026: the Worker and its Durable Object fit the free plan (100,000 requests a day). TURN is free for the first 1,000 GB, then US$0.05 a GB sent to players. It is only used when two players can't connect directly.

The page's address is checked before a TURN pass is given, and one internet address gets 60 an hour. Someone set on it could still fake the first and use your allowance, so set a billing notification in the dashboard. Deleting the TURN key stops all use at once.
