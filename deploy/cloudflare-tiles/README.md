# WineGIS tile Worker

Serves the static map tiles from PMTiles archives in Cloudflare R2, and renders the slope and aspect tiles from
the elevation grid there, at the same `/tiles/...` paths as the Go server. `winegis.com` loads its tiles from it directly; a local server does not (see [Turning it on](#turning-it-on)).

## URLs

| Path | R2 object |
| --- | --- |
| `/tiles/<archive>/{z}/{x}/{y}[.ext]` | `<archive>.pmtiles` |
| `/tiles/france-terrain/<region>/{z}/{x}/{y}[.ext]` | `france-terrain/<region>.pmtiles` |
| `/tiles/italy-geography/<name>/{z}/{x}/{y}[.ext]` (z7-14) | `geography/<name>.pmtiles` |
| `/tiles/slope/{z}/{x}/{y}[.ext]`, `/tiles/aspect/...` (z10-16) | `dem/<tx>_<ty>.bin` |
| `/tiles/<archive>/tile.json` | `<archive>.pmtiles` |
| `/<archive>.pmtiles`, `/geography/<name>.pmtiles`, ... (byte ranges) | the object itself |
| `/current/` + any of the above | `current/` + the same object (the normal prefix, see [Updating current/](#updating-current)) |
| `/current/revisions.json` | `current/revisions.json`, for debugging (one minute) |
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

Lifetimes (`Cache-Control`):

| Prefix | Direct | Behind CloudFront (`X-Winemap-Proxied`) |
| --- | --- | --- |
| `/current/` tiles and tile.json | `public, max-age=600, s-maxage=604800` (seven days in shared caches) | `public, max-age=600, s-maxage=60` |
| `/current/` slope, aspect, `.pmtiles` files | `public, max-age=600`, plus `Cloudflare-CDN-Cache-Control: no-store` | `public, max-age=600, s-maxage=60` |
| `/v/<version>/` | `public, max-age=31536000, immutable` | tiles one day, tile.json five minutes |
| none (bucket root) | tiles one day, tile.json five minutes | the same |

Versioned URLs are `immutable` for a year, so a version must never be reused for other data. The unversioned
bucket root is legacy: it is empty today, so it answers `404`, and it is left as it was. Its archives would be
replaced in place without revisions, and the zone (Free plan) cannot purge, so use `/current/` instead.

There are two ways to use the Worker: behind the site's CloudFront distribution (next section, no DNS change), or
on its own host (the rest of this file). Do not combine them.

## Behind CloudFront

Route 53 and the public URLs stay as they are; CloudFront fetches `/tiles/*`, slope and aspect included, from
the Worker's `workers.dev` host and is the edge cache.

1. Create the bucket and token (steps 1, 3 and 4 of the setup below) and fill `current/` (see
   [Updating current/](#updating-current)), or upload a version with `deploy/upload-r2.sh <version>`.
   Upload every archive and `dem/` first: there is no fallback to the Go server.
2. `npm ci && npx wrangler deploy --env cloudfront`, which deploys `winemap-tiles.<subdomain>.workers.dev`.
3. In `deploy/terraform/terraform.tfvars`, then `plan -out` and an approved apply:

   ```hcl
   tiles_worker_domain      = "winemap-tiles.<subdomain>.workers.dev"
   tiles_worker_path_prefix = "/current" # or "/v/<version>"
   ```

Leave `VITE_TILES_ORIGIN` unset and set `WINEMAP_TILES_ORIGIN=https://winegis.com` (see [Turning it on](#turning-it-on)). CloudFront sends `X-Winemap-Proxied`, which makes `tile.json`
URLs relative and keeps lifetimes that do not depend on the prefix, because visitors do not see it. With `/v/<version>`
those are a day for tiles; after changing the prefix, invalidate `/tiles/*` in CloudFront, and browsers can keep old
tiles for a day. With `/current`, the shared `path` cache policy in `deploy/terraform/cloudfront.tf` (min TTL 0, default
0, max one year) follows `s-maxage=60`: CloudFront asks the Worker again after a minute, and browsers keep a tile for ten
minutes minus CloudFront's `Age`. A change in `current/` then reaches new visitors within about two minutes (revisions
plus CloudFront), with no invalidation. Emptying `tiles_worker_domain` switches back.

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

Then fill `current/` and keep it up to date as in the next section. The Worker itself is deployed only when its
code changed: `(cd deploy/cloudflare-tiles && npm ci && npx wrangler deploy)`.

## Updating current/

`current/` holds only the latest data. Uploading the changed files is the whole update: no version, no purge (the
`winegis.com` zone is on the Free plan, and our token cannot purge), no Worker deploy and no server restart.

```sh
export R2_ACCOUNT_ID=... R2_BUCKET=winemap-tiles R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=...

# Once: copy an uploaded version inside R2 (no download, the source stays) and write revisions.json.
deploy/upload-r2.sh --init-current 20261222-phase2 --dry-run
deploy/upload-r2.sh --init-current 20261222-phase2

# After a pipeline run: compare .data/build with current/ and send only what differs.
deploy/upload-r2.sh --current --dry-run      # lists uploads and the revisions that would change
deploy/upload-r2.sh --current
# Or only some files (paths below .data/build, or the build paths themselves), or every dem/*.bin:
deploy/upload-r2.sh --current climats.pmtiles france-terrain/beaujolais.pmtiles
deploy/upload-r2.sh --current --dem
curl -s https://tiles.winegis.com/current/revisions.json
```

How it works:

- `current/revisions.json` (written by `deploy/r2_current.py`) maps each archive to a revision, e.g.
  `{"schema":1,"files":{"climats.pmtiles":"84c1605ae5b6",...},"dem":"d3bf580b475b"}`. A revision is a hash of the object's
  size and R2 ETag (the MD5, or for multipart uploads the MD5 of the 8 MiB parts' MD5s), so the same bytes keep the same
  revision. All `dem/*.bin` share `dem`, a hash of every elevation file's name, size and ETag: adding, changing or
  removing one changes it.
- The script compares size and ETag with the local files, computing the multipart ETag locally, so nothing is
  downloaded. It uploads the differing files, then rewrites `revisions.json` **last** (`max-age=60`), changing only the
  entries of what it sent or removed. Files missing locally stay in R2 unless `--delete` is given (with `--dem`, only
  `dem/`). `--force` sends the selection even when R2 already holds the same bytes, which keeps the revisions.
- The Worker reads `revisions.json` at most once a minute per isolate and data centre (memory and `caches.default`),
  and puts the revision into the edge cache key of every `/current/` tile and tile.json (`?rev=`), `dem` for slope and
  aspect. Tiles of unchanged archives stay cached; those of a changed one are made again within a minute. PMTiles
  directories are cached per archive and revision, and the `dem/` listing is redone when `dem` changes. A missing or
  invalid `revisions.json` does not stop the tiles: every object then has the revision `unknown`, and its edge entries
  live a minute only.
- Browsers keep `/current/` answers ten minutes (`max-age=600`), so a change reaches everyone within about 11 minutes,
  new visitors within a minute. The Worker drops the edge entry's `Age`, which would otherwise count against those ten
  minutes and make browsers ask again for every tile.
- Static tiles and tile.json stay in `caches.default` for seven days (`s-maxage=604800`) under a key that holds the
  revision, so the long lifetime does not delay a change. Slope and aspect, archive files, errors, and every answer
  while `revisions.json` is missing or invalid carry `Cloudflare-CDN-Cache-Control: no-store` instead.
- Keep [Workers Caching](https://developers.cloudflare.com/workers/cache/), configured in `wrangler.toml` and off here, off.
  It would cache in front of the Worker by URL, which holds no revision, and hide a data change for up to seven days.
- Between the data upload and `revisions.json`, a tile missing from the edge cache is already made from the new archive
  (R2 reads check the archive's ETag), but cached tiles stay old until `revisions.json` changes. A run cut short
  before `revisions.json` is completed by running it again: unchanged files are skipped, and the revisions are then written.

Real uploads (and `--init-current`) run from a clean `master` only, like `release.sh`. To publish from another branch or
a dirty tree, set `WINEMAP_ALLOW_BRANCH_UPLOAD=1` for `--current` and `--init-current`. Dry runs need only read access.

Rollback: there is no older copy in `current/`. Either upload the previous files again (their revisions change back
to the old values, so tiles of the old revision still in the edge cache are hits again), or point the origin back at an
immutable version (`WINEMAP_TILES_ORIGIN=https://tiles.winegis.com/v/20261222-phase2`, or
`tiles_worker_path_prefix = "/v/20261222-phase2"` behind CloudFront). Versions under `v/` are never deleted by these
scripts.

### Versions

A version under `v/<version>/` is uploaded whole and never changes (use the version given to `deploy/upload-data.sh`):

```sh
deploy/upload-r2.sh --dry-run 20261222-0900   # lists the files, sends nothing
deploy/upload-r2.sh 20261222-0900
curl -sI https://tiles.winegis.com/v/20261222-0900/tiles/climats/5/16/11.mvt
```

## Turning it on

On `winegis.com` the web app loads its tiles and `vineyards/tile.json` from `https://tiles.winegis.com/current` without
any setting (`PRODUCTION_TILES_ORIGIN` in `web/src/map/tileOrigin.ts`); other hosts, such as a local server, keep using
their own `/tiles/`.

To use another origin, set one of these to `https://tiles.winegis.com/current` (or `https://tiles.winegis.com/v/<version>`); the first that is set wins:

1. `VITE_TILES_ORIGIN` when building the web app
2. `window.__WINEMAP_CONFIG__.tilesOrigin` in the page
3. `WINEMAP_TILES_ORIGIN` in the Go server's environment, which adds `<meta name="winemap-tiles-origin">` to every page

The third needs no new build: change it and restart the server. `WINEMAP_TILES_ORIGIN=https://winegis.com` sends
production back through CloudFront; removing the variable leaves the default above. With `/current` this is
needed once: later data changes need no restart. To switch from a version to `/current`, run `--init-current` with
that version first, so both serve the same data. Tiles do not fall back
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
