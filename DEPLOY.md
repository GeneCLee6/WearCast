# WearCast deployment guide (Vercel)

How to deploy WearCast to Vercel, and how the API key is kept safe.

## 0. Background: why the `/api/weather` proxy has to exist

Vite only injects **`VITE_`-prefixed** environment variables into client code, and it does so by
**compiling them into the JS bundle**. So if the key were managed as `VITE_WEATHER_API_KEY`, anyone
could open DevTools on the live site, search the bundle, and walk away with your OpenWeatherMap key —
and your quota.

WearCast is therefore built like this:

```
browser  ──►  /api/weather (Vercel serverless function, same origin)  ──►  OpenWeatherMap
              ▲ WEATHER_API_KEY (server-side env var) is added here, and only here
```

- `api/weather.ts`: the Vercel serverless function entry point (HTTP plumbing only).
- `api/_weatherProxy.ts`: the runtime-agnostic core logic (parameter validation, the provider
  registry, error translation). The leading `_` stops Vercel treating it as a public endpoint.
- The client-side `OpenWeatherMapAdapter` only calls `/api/weather` and **holds no key at all**. The
  `WeatherApiClient` interface is unchanged, so the Domain layer is unaffected.

## 1. Local development

`vite dev` does not run Vercel serverless functions, so `vite.config.ts` mounts a dev/preview
middleware (`wearcastWeatherApiPlugin`) that reuses the exact same `handleWeatherProxy` logic.

```bash
cp .env.example .env      # then set WEATHER_API_KEY in .env (note: no VITE_ prefix)
npm install
npm run dev               # http://localhost:5173, with /api/weather working
```

The `vercel` CLI is not required. If you want to exercise the serverless function exactly as
production does:

```bash
npm i -g vercel
vercel dev
```

Both behave the same; `npm run dev` is fine for day-to-day work.

### Developing without an API key

Without a key the app shows a clear setup banner rather than a blank screen. To see the UI populated
with weather, add `VITE_USE_MOCK_WEATHER=true` to `.env` (development mode only — production builds
ignore it).

## 2. Deploy to Vercel (default *.vercel.app URL)

1. Sign in at <https://vercel.com> with GitHub, choose **Add New… → Project**, and import the
   `GeneCLee6/wearcast` repository.
2. The framework preset is detected as **Vite**. `vercel.json` already sets the build command
   (`npm run build`) and output directory (`dist`), so nothing needs changing by hand.
3. Under **Settings → Environment Variables**, add the following (tick Production, Preview and
   Development):

   | Name | Value | Notes |
   |---|---|---|
   | `WEATHER_API_KEY` | your OpenWeatherMap key | **Do not** add a `VITE_` prefix |
   | `VITE_WEATHER_PROVIDER` | `openweathermap` | Optional — this is the default |
   | `WEATHERAPI_COM_KEY` | your WeatherAPI.com key | Only needed when switching to the `weatherapi` provider |

4. Press **Deploy**. You will get a URL like `https://wearcast-xxxx.vercel.app`.
5. Verify: open `https://<your-url>/api/weather?op=status`. It should return
   `{"providers":{"openweathermap":true,...},"configured":true}`. If `configured` is `false`, the
   environment variable is either missing or was added after the last deployment.

> ⚠️ Always redeploy after changing environment variables. Vercel does not apply them to existing
> deployments retroactively.

## 3. (Later) Attaching your own domain, `wearcast.<your-domain>`

**No domain has been purchased yet, so skip this section for now and come back once you own one.**

Prerequisite: buy a domain from any registrar (Cloudflare Registrar, Namecheap, Porkbun, and so on) —
for example `example.com`.

The recommended approach is **one subdomain per project**, with each project as its own independent
Vercel project:

1. Open the **wearcast** project in Vercel → **Settings → Domains**.
2. Enter `wearcast.example.com` → **Add**.
3. Vercel shows the DNS record to create. Add it in your registrar's DNS panel:

   | Type | Name | Value | TTL |
   |---|---|---|---|
   | `CNAME` | `wearcast` | `cname.vercel-dns.com` | Auto / 3600 |

   (If you later point the apex domain `example.com` at a Vercel project, that one needs an `A`
   record to Vercel's IP rather than a CNAME — apex domains cannot use CNAME. Subdomains always use
   CNAME.)
   
   If your DNS is hosted on Cloudflare, set the record to **DNS only** (grey cloud), not Proxied.
   Proxying puts Cloudflare in front of Vercel, which breaks certificate validation and can cause
   redirect loops.
4. Return to the Vercel Domains page and wait for verification — usually a few minutes, though DNS
   caches can take hours. Once verified, Vercel issues and renews a Let's Encrypt HTTPS certificate
   automatically.
5. `https://wearcast.example.com` now works, and the original `*.vercel.app` URL keeps working too.

Other projects (GeneLab, CoverCompass, …) follow the same pattern: their own Vercel project and their
own `<project>.example.com` CNAME. They do not need to share one Vercel project.

## 4. Post-deployment checklist

- [ ] `https://<url>/` loads with no "no weather API key configured" banner.
- [ ] The Hsinchu and Melbourne cards show real temperatures.
- [ ] `https://<url>/api/weather?op=status` returns `configured: true`.
- [ ] In the DevTools Network panel, the client calls **only** your own `/api/weather` — there are no
      direct requests to `api.openweathermap.org`.
- [ ] Searching DevTools Sources for your key string finds **nothing**. This is the whole point of
      the proxy.
- [ ] A mobile browser can "Add to Home Screen" and the icon renders correctly (the 192/512 PNGs in
      `public/icons/`).
