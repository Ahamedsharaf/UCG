# UGC Factory

UGC Factory turns a public product link into a set of creator scripts, shot directions, X posts and optional short videos. The React interface and Cloudflare Worker ship together. The Worker calls Context.dev for product details and YouArt’s Muse Video 2 for rendering. GPT writing with photo input is optional.

## Try the studio

Use Node.js 22.18+ or Node.js 24.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Select **AirPods Max**, **Nike** or **rhode**, then choose the number of variations, aspect ratio and duration. **Create video** opens the review screen. All three sample links use local data. The gallery plays silent, licensed stock clips with suggested scripts. See [media credits](CREDITS.md).

Any other public URL starts a [Context.dev page read](https://docs.context.dev/api-reference/web-scraping/scrape). The default uses its [keyless trial quota](https://docs.context.dev/keyless) and builds scripts from product metadata, JSON-LD and page text. Blocked pages have a manual entry option. Check product claims, prices and references before use.

## Render with YouArt

1. In **API settings**, enter a [personal YouArt API key](https://youart.ai/api/keys) with `generations:read` and `generations:write`. The key stays in memory for the current page. The app sends it to its own Worker over the same origin. Use a deployment you trust over HTTPS or localhost.
2. Review the photo, script, shots and X post for each variation. Upload a JPG, PNG or WebP up to 8 MB if needed. Removing the reference allows text-only generation.
3. Choose **Review cost** and check the estimate. **Confirm & render** submits paid requests. The estimate uses [Muse Video 2’s published rate](https://youart.ai/api/models/muse-video-2) of $0.05 per second. Check the current YouArt price. The app uploads the selected reference once per batch and sends one generation per script with a unique idempotency key. It never automatically retries a submission. If a submission is unconfirmed, check YouArt before resubmitting.
4. Open **My videos** on this device. Job metadata, scripts and result links are saved in local storage. Polling runs every five seconds for up to 30 minutes with the tab visible and the key available. Reconnect after reloading. Refresh an older or paused job manually. Removing a local record does not cancel a job or delete it at YouArt. Download completed videos before their provider links expire.

The app produces 1–6 variations, in 9:16, 16:9 or 1:1, at 10, 15, 20 or 30 seconds. Muse Video 2 supports 720p and synchronized sound. Scripts and posts are editable. Nothing is published to social networks.

## Optional server keys

For a private team deployment, store secrets in Cloudflare Workers settings. Locally, copy `.dev.vars.example` to `.dev.vars`, fill only the keys you need and restart the development server. Never use a `VITE_` prefix for secrets.

| Worker secret         | Purpose                                                                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FACTORY_ACCESS_CODE` | A long random passphrase required to unlock any server keys. Enter it in the studio’s API settings.                                                                 |
| `CONTEXT_DEV_API_KEY` | Enables paid structured extraction of features, price and images. Select the paid analysis option on the form to use it. Use an account key for production traffic. |
| `OPENAI_API_KEY`      | Enables optional paid GPT scripts. Selecting this option sends the product facts and first available image URL to GPT-4.1 mini using the Responses API.             |
| `YOUART_API_KEY`      | Enables shared rendering. A personal YouArt key takes precedence.                                                                                                   |

The paid analysis and GPT options are off by default. Selecting them on a non-sample URL can incur charges when creating the draft, before rendering. No server keys are needed for the sample workflow. Keep shared deployments behind Cloudflare Access, set provider spending controls, and restrict access to trusted users. The access code grants everyone who has it the same provider permissions.

## Verification and deployment

```sh
npm test
npm run build
npm run preview
```

Tests use simulated provider responses and block unexpected external requests. The build type-checks the project and bundles the Worker and static assets with the Cloudflare Vite plugin. The preview command serves the most recent production build.

To publish to your own Cloudflare account, sign in with `npx cf auth login` and run `npm run deploy`. The Worker name is `ugc-factory` in `cloudflare.config.ts`. For GitHub-based deployment, connect the repository in Workers Builds and use the repository root with `npm run deploy` as the deployment command. Configure access and secrets before allowing shared usage.
