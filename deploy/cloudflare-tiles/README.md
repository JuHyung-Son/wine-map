# WineGIS tile Worker

Serves the static map tiles from PMTiles archives in Cloudflare R2, and renders the slope and aspect tiles from
the elevation grid there, at the same `/tiles/...` paths as the Go server. It is optional: the site uses it only when a tile origin is configured (see below).

## URLs

| Path | R2 object |
| --- | --- |
| `/tiles/<archive>/{z}/{x}/{y}[.ext]` | `<archive>.pmtiles` |
| `/tiles/france-terrain/<region>/{z}/{x}/{y}[.ext]` | `france-terrain/<region>.pmtiles` |
| `/tiles/italy-geography/<name>/{z}/{x}/{y}[.ext]` (z7-14) | `geography/<name>.pmtiles` |
| `/tiles/slope/{z}/{x}/{y}[.ext]`, `/tiles/aspect/...` (z10-16) | `dem/<tx>_<ty>.bin` |
| `/tiles/<archive>/tile.json` | `<archive>.pmtiles` |
| `/<archive>.pmtiles`, `/geography/<name>.pmtiles`, ... (byte ranges) | the object itself |
| `/v/<version>/` + any of the above | `v/<version>/` + the same object |

- The extension is ignored, as in the Go server; the content type comes from the archive.
- `400` for an invalid z/x/y, `204` for a tile the archive does not hold, `404` for an unknown archive.
- Terrain archives keep detailed zooms only around vineyards. As in the Go server, a missing terrain tile up to
  z16 is upsampled from its nearest stored ancestor, and is `204` only where there is none. Stored tiles are
  byte-identical to the Go server's; upsampled ones can differ by one 0.1 m rounding step.
- Slope and aspect are 256 px RGBA PNGs computed from the 5 m Lambert-93 grid, as in the Go server, and not from the
  terrain archives, whose resampled pixels fall into other classes. They cover the grid's departments only: `204`
  outside, `503` when `dem/` was not uploaded. An isolate lists `dem/` every five minutes at most.
  `test/analysis-golden.json` holds tiles rendered by the Go server; `internal/server/analysis_golden_test.go` writes it.
- `tile.json` holds absolute tile URLs on this host; the Go server's are relative.
- `tile.json` takes the attribution from `src/archives.ts`, else from the archive's metadata (`vineyards`).

Versioned URLs are `immutable` for a year, so a version must never be reused for other data. Unversioned
ones keep the Go server's lifetimes (tiles one day, tile.json five minutes). After replacing an unversioned archive, purge the
`tiles.winegis.com` cache in Cloudflare or wait a day.

There are two ways to use the Worker: behind the site's CloudFront distribution (next section, no DNS change), or
on its own host (the rest of this file). Do not combine them.

## Behind CloudFront

Route 53 and the public URLs stay as they are; CloudFront fetches `/tiles/*`, slope and aspect included, from
the Worker's `workers.dev` host and is the edge cache.

1. Create the bucket and token (steps 1, 3 and 4 of the setup below) and upload with `deploy/upload-r2.sh <version>`.
   Upload every archive and `dem/` first: there is no fallback to the Go server.
2. `npm ci && npx wrangler deploy --env cloudfront`, which deploys `winemap-tiles.<subdomain>.workers.dev`.
3. In `deploy/terraform/terraform.tfvars`, then `plan -out` and an approved apply:

   ```hcl
   tiles_worker_domain      = "winemap-tiles.<subdomain>.workers.dev"
   tiles_worker_path_prefix = "/v/<version>" # empty for unversioned archives
   ```

Leave `VITE_TILES_ORIGIN` and `WINEMAP_TILES_ORIGIN` unset. CloudFront sends `X-Winemap-Proxied`, which makes `tile.json`
URLs relative and keeps the unversioned lifetimes, because visitors do not see the version. After changing the prefix,
invalidate `/tiles/*` in CloudFront; browsers can keep old tiles for a day. Emptying `tiles_worker_domain` switches back.

## Setup

For the Worker on its own host. Needed once:

1. A Cloudflare account with **R2** and the **Workers Paid** plan. Upsampling a 512 px terrain tile takes more
   than the free plan's 10 ms of CPU per request.
2. `winegis.com` as an **active zone in that account**: a Worker custom domain requires it, and the domain's DNS is
   in Route 53 today. Before moving the name servers, copy every record (CloudFront aliases, MX, SPF, DKIM, DMARC, ACM
   validation), and keep the CloudFront records "DNS only". `deploy/terraform` manages records in Route 53, so plan that
   change with it. Otherwise set `routes` in `wrangler.toml` to a host on a domain that is already on Cloudflare.
   `*.workers.dev` is no substitute on its own: the edge cache does not work there.
3. The bucket named in `wrangler.toml`: `npx wrangler r2 bucket create winemap-tiles`. It can stay private.
4. An R2 API token with Object Read & Write on that bucket, for the upload.

Then, for each data version (use the version given to `deploy/upload-data.sh`):

```sh
export R2_ACCOUNT_ID=... R2_BUCKET=winemap-tiles R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=...
deploy/upload-r2.sh --dry-run 20261222-0900   # lists the files, sends nothing
deploy/upload-r2.sh 20261222-0900
(cd deploy/cloudflare-tiles && npm ci && npx wrangler deploy)   # only when the Worker changed
curl -sI https://tiles.winegis.com/v/20261222-0900/tiles/climats/5/16/11.mvt
```

## Turning it on

Set one of these to `https://tiles.winegis.com/v/<version>` (or without `/v/...`); the first that is set wins:

1. `VITE_TILES_ORIGIN` when building the web app
2. `window.__WINEMAP_CONFIG__.tilesOrigin` in the page
3. `WINEMAP_TILES_ORIGIN` in the Go server's environment, which adds `<meta name="winemap-tiles-origin">` to every page

The third needs no new build: change it and restart the server. Removing it switches back. Tiles do not fall back
to the Go server when an archive or `dem/` is missing in R2, so upload all of them first. The list of moved sources is
`web/src/map/tileOrigin.ts`; add a new archive there after uploading it.

## Development

```sh
npm ci && npm test && npm run typecheck
npx wrangler r2 object put winemap-tiles/climats.pmtiles --file=../../.data/build/climats.pmtiles --local
npm run dev -- --port 8787
WINEMAP_TILES_ORIGIN=http://127.0.0.1:8787 go run ./cmd/server   # from the repository root
```

Load the local objects one at a time and with `dev` stopped: the local bucket allows a single writer.
