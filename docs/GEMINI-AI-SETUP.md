# Gemini AI setup

MusicKK's AI Search, AI Discover, AI Radio, and Track Insights use the server-side `GEMINI_API_KEY`. The Android/web client calls MusicKK's `/api/ai/*` endpoints; it does not need or store a Google API key on the device.

## Cloudflare Workers deployment

Add the key as a Worker secret (do not commit it to the repository):

```sh
npx wrangler secret put GEMINI_API_KEY
```

Paste the key when Wrangler prompts for it, then deploy the Worker:

```sh
npx wrangler deploy
```

The Worker entry point forwards its secret bindings to the AI routes. A missing key returns a clear `503` response, a rejected key returns `403`, and quota exhaustion returns `429`.

## Local development

Copy `.env.example` to `.env`, set `GEMINI_API_KEY` in the local environment, and run the server using the normal development command.

Never place the key in `VITE_*` variables, source files, app assets, screenshots, or client-side local storage. Those values can be extracted from a distributed APK or browser bundle.
