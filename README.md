# Bharat Scheme Navigator

This project turns the `Bharat-Scheme Navigator (2026)` prompt into a public AI chatbot on the web, with optional WhatsApp support.

It now does three things:

1. Serves a public chat website anyone can open in a browser
2. Sends the user's question to OpenAI with your Bharat-Scheme rules
3. Optionally replies on WhatsApp through a Meta webhook

## What Is Included

- `src/server.js` - web server, chat API, and WhatsApp webhook
- `src/openai.js` - OpenAI Responses API call
- `src/whatsapp.js` - WhatsApp send-message helper
- `src/prompt.js` - Bharat-Scheme Navigator system instructions
- `src/public/` - public web chat interface
- `.env.example` - required secrets and configuration

## Requirements

- Node.js 18 or newer
- An OpenAI API key
- A public HTTPS URL for deployment
- A Meta developer app only if you also want WhatsApp

## Setup

### 1. Create your environment file

Create a `.env` file in the project root and copy values from `.env.example`.

Required values:

- `OPENAI_API_KEY`

Optional values:

- `PORT`
- `OPENAI_MODEL`
- `OPENAI_USE_WEB_SEARCH`
- `WEBHOOK_VERIFY_TOKEN`
- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`

Recommended default model:

- `gpt-5.4-mini`

The OpenAI models page documents current model options for the API:
[OpenAI Models](https://developers.openai.com/api/docs/models)

### 2. Start the server

Run:

```powershell
node src/server.js
```

Health check:

[http://localhost:3000/health](http://localhost:3000/health)

Public chat page:

[http://localhost:3000/](http://localhost:3000/)

## Public Web Deploy On Render

Use these Render values:

- `Runtime`: `Node`
- `Build Command`: leave blank
- `Start Command`: `node src/server.js`
- `Root Directory`: leave blank

Required Render environment variables for the public web bot:

- `OPENAI_API_KEY`
- `OPENAI_MODEL=gpt-5.4-mini`
- `OPENAI_USE_WEB_SEARCH=true`

After deploy, anyone can open your Render URL and use the bot in a browser.

## Optional WhatsApp Setup

If you also want WhatsApp, keep reading. The web bot works without these steps.

### 3. Expose your local server

During Meta webhook setup, your server needs a public HTTPS URL. You can use any tunnel you trust.

Example result:

`https://your-public-url.example/webhook`

### 4. Connect the webhook in Meta

In your Meta developer app:

1. Open the WhatsApp product configuration
2. Set the callback URL to your public `/webhook` URL
3. Set the verify token to the same `WEBHOOK_VERIFY_TOKEN` value from `.env`
4. Subscribe to message events

Official Meta docs:

- [WhatsApp Cloud API Getting Started](https://developers.facebook.com/docs/whatsapp/cloud-api/get-started)
- [WhatsApp Cloud API Webhooks](https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks)
- [WhatsApp Cloud API Send Messages](https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-messages)

### 5. Add your WhatsApp credentials

From Meta, copy:

- permanent or test `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`

Paste them into `.env`.

### 6. Test the bot

Send a WhatsApp message such as:

`What schemes are available for a low-income widow in Uttar Pradesh?`

The bot should answer using the Bharat-Scheme format.

## Simplest Render Deploy

This project is already set up for the easiest Render route:

- native `Node` runtime
- no Docker
- no build step
- start command: `node src/server.js`

### Render fields

When creating the web service on Render, use:

- `Name`: `bharat-scheme-whatsapp-bot`
- `Runtime`: `Node`
- `Build Command`: leave blank
- `Start Command`: `node src/server.js`

### Render environment variables

For the public web bot:

- `OPENAI_API_KEY`
- `OPENAI_MODEL=gpt-5.4-mini`
- `OPENAI_USE_WEB_SEARCH=true`

If you also want WhatsApp:

- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WEBHOOK_VERIFY_TOKEN`

You do not need to set `PORT` manually unless you want to override it.

Render says Node web services receive a public `onrender.com` URL, and environment variables are set from the service's Environment page:

- [Render Web Services](https://render.com/docs/web-services)
- [Render Environment Variables](https://render.com/docs/configure-environment-variables)

## Behavior

The bot is configured to:

- prioritize official Indian government sources
- prefer 2026 updates
- flag older guidance as `Legacy Scheme - Verify Latest 2026 Guidelines.`
- refuse to use Aadhaar, PAN, and other sensitive identifiers
- answer in your required structure

## Important Notes

- This starter keeps short conversation history only in memory. Restarting the server clears it.
- The public web version uses a simple cookie-based session to keep short chat context.
- The webhook server currently handles text and basic interactive replies.
- The project uses Node's built-in `fetch`, so no external packages are required.
- If your OpenAI account or selected model does not allow web-search tools, set `OPENAI_USE_WEB_SEARCH=false` until you switch to a compatible model.

## Next Good Upgrades

- deploy to Render, Railway, Fly.io, or a VPS
- add a database for conversation history
- add rate limiting and signature validation
- log cited official source URLs separately
- add Hindi and regional language replies
- add a human handoff flow
