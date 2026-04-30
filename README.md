# Bharat Scheme Navigator

This project now supports two hosting paths:

1. `Cloudflare Pages + Functions` for the best free public web hosting option
2. `Render` for a simple Node web service deployment

The same Bharat-Scheme Navigator experience is available as a public web chatbot, and the Node app also keeps optional WhatsApp support.

## Cloudflare Pages Structure

- `public/` - static frontend assets for Cloudflare Pages
- `functions/api/chat.js` - Pages Function for chat requests
- `functions/health.js` - Pages Function health endpoint
- `wrangler.toml` - local/dev config for Pages

## Existing Node App

- `src/server.js` - Node server for Render or other Node hosts
- `src/openai.js` - OpenAI Responses API call
- `src/whatsapp.js` - WhatsApp send-message helper
- `src/prompt.js` - Bharat-Scheme Navigator system instructions
- `src/public/` - public web chat UI for the Node version

## Cloudflare Pages Deploy

Cloudflare’s Pages docs say:

- static assets can be deployed with Pages
- dynamic routes can be added with `functions/`
- environment variables are set in the dashboard under `Settings > Variables and Secrets`

Official docs:

- [Cloudflare Pages overview](https://developers.cloudflare.com/pages/)
- [Pages Functions get started](https://developers.cloudflare.com/pages/functions/get-started/)
- [Pages Functions bindings](https://developers.cloudflare.com/pages/functions/bindings/)
- [Pages Functions local development](https://developers.cloudflare.com/pages/functions/local-development/)

### Create the project

1. Push this repo to GitHub
2. In Cloudflare, open `Workers & Pages`
3. Click `Create application`
4. Choose `Pages`
5. Connect your GitHub repo
6. Choose this repo

### Use these build settings

- `Framework preset`: `None`
- `Build command`: leave blank
- `Build output directory`: `public`

### Add these environment variables

For both production and preview if needed:

- `OPENAI_API_KEY`
- `OPENAI_MODEL` = `gpt-5.4-mini`
- `OPENAI_USE_WEB_SEARCH` = `true`

### Resulting routes

- `/` - public chatbot page
- `/api/chat` - AI chat endpoint
- `/health` - health check

## Render Deploy

If you still want Render for the Node version:

- `Runtime`: `Node`
- `Build Command`: leave blank
- `Start Command`: `node src/server.js`
- `Root Directory`: leave blank

Required Render environment variables for the public web bot:

- `OPENAI_API_KEY`
- `OPENAI_MODEL=gpt-5.4-mini`
- `OPENAI_USE_WEB_SEARCH=true`

Optional WhatsApp variables for the Node version:

- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WEBHOOK_VERIFY_TOKEN`

## Notes

- The Cloudflare version is the better free hosting path for a public bot.
- The short conversation memory is in-memory only, so it is best-effort and can reset between isolates or deploys.
- Do not share Aadhaar, PAN, bank details, passwords, or other sensitive identifiers in the chatbot.
