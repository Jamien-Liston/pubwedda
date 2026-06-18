# Pubwedda

A private pub atmospherics journal – weather, season and time-of-day, served as an editorial dispatch with drinks recommendations.

"Pubwedda" – pub weather.

## Stack

- **Frontend** – single `index.html`, no build step, hosted on GitHub Pages
- **Weather** – Open-Meteo (free, no key)
- **Reverse geocoding** – Nominatim (free, no key)
- **AI** – Anthropic Claude API via Cloudflare Worker proxy
- **Auth** – shared passphrase in localStorage

## File layout

```
pubwedda/
├── index.html      ← deploy to GitHub Pages
├── worker.js       ← deploy to Cloudflare Workers
└── README.md
```

## Setup

### 1 – GitHub org and repo

- Create the `Jamosk` organisation on GitHub (free)
- Create a repo `pubwedda` inside it
- Push `index.html`
- Settings → Pages → Source: `main` branch, root
- Site will be live at `https://jamosk.github.io/pubwedda/`

### 2 – Cloudflare Worker (the API key proxy)

- Sign up at workers.cloudflare.com (free tier covers 100k requests/day)
- Create a new Worker → paste contents of `worker.js`
- Settings → Variables → Add secret:
  - Name – `ANTHROPIC_API_KEY`
  - Value – your Anthropic API key
- Deploy. Note the worker URL, like `https://pubwedda-proxy.YOURNAME.workers.dev`
- In `worker.js`, the `ALLOWED_ORIGINS` list already includes `https://jamosk.github.io` – update if your Pages URL differs
- In `index.html`, replace `PROXY_URL` with your actual Worker URL

### 3 – Anthropic API key

- Go to console.anthropic.com → API Keys → Create
- Drop it into the Cloudflare Worker secret above
- Never commit the key anywhere

### 4 – Local testing

```
cd pubwedda
python3 -m http.server 8000
# open http://localhost:8000 in a real browser (NOT the Claude app artifact preview)
```

The Worker's `ALLOWED_ORIGINS` already includes `http://localhost:8000`.

**Note** – geolocation only works on `https://` or `http://localhost`. Opening `index.html` directly via `file://`, or previewing in the Claude app, will fail with a permissions error.

## Configuration

In `index.html`, top of the script block:

```js
const PASSPHRASE = 'Pubceiling';
const PROXY_URL = 'https://YOUR-WORKER-NAME.YOUR-SUBDOMAIN.workers.dev';
const MODEL = 'claude-sonnet-4-5';
```

Swap to Haiku for cheaper trial – `'claude-haiku-4-5-20251001'`.

## How it works

1. User enters passphrase – stored in localStorage so subsequent visits skip the gate
2. App requests geolocation once – stored locally with reverse-geocoded suburb name
3. Open-Meteo gives current conditions plus next 12 hours
4. Frontend computes session (morning, lunch, afternoon, happy hour, night) and Australian season (summer, autumn, winter, spring)
5. Page background tints subtly based on season
6. All of that goes to the Cloudflare Worker, which forwards to Anthropic with the hidden API key
7. Claude returns JSON – dispatch paragraph, three drink cards, verdict score
8. Reload button hits step 4 again – fresh dispatch each time

### Session behaviour

- **Morning (before 11am)** – the user gets called a scallywag, drinks lean Bloody Mary / Espresso Martini / Mimosa territory
- **Lunch (11–2)** – civilised midday drinks, food-friendly
- **Afternoon (2–5)** – the 3pm pint, session beers, chilled reds, spritzes
- **Happy hour (5–8)** – knockoff drinks, bigger flavours, classic cocktails
- **Night (8pm+)** – nocturnal mode, stouts, amari, barrel-aged things

### Seasonal colour wash

Backgrounds shift subtly:
- Summer – warm gold
- Autumn – rust amber
- Winter – cool slate-cream
- Spring – pale green-cream

## Costs

- GitHub Pages – free
- Cloudflare Workers – free up to 100k requests/day
- Open-Meteo – free, no key
- Nominatim – free, no key
- Anthropic API – pay-per-use, but Sonnet at this prompt size is fractions of a cent per dispatch

## Collaboration

Repo lives under the `Jamosk` org. Both members of the org can push directly or work via PRs from feature branches – same workflow as MaxWeight.

## Ideas parked for later

- Pub data – names, hours, vibe – via Google Places, hand-curated, or community list
- "Save this dispatch" – would need Supabase
- Counter for "dispatches issued"
- A "punter mode" toggle – simpler vocab when the user is past their literary best
