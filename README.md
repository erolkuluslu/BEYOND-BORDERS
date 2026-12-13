# Beyond Borders · Our Little Time Capsule

A shared soundtrack and a handwritten book for Düsseldorf, December 2026.

Beyond Borders is a digital scrapbook for a group of Erasmus+ friends. Turn the pages, collect songs in three shared playlists and find friends planning a visit to the same city.

The public source includes the Düsseldorf group photograph, an empty memory collection and placeholder Spotify links.

**Photo rights.** The [Düsseldorf group photograph](public/assets/duesseldorf.webp) is shared here with the project and is expressly excluded from the MIT software license. All rights remain with their respective holders. Please replace it with your own photograph before redistributing this project or hosting your own edition. Keep the same filename or update `src/features/GroupPhoto.tsx` and `src/features/friends/Friends.tsx` with a new image and description.

## Run locally

Use Node.js 24 and npm. From the public project root run the following.

```sh
npm install
npm run dev
```

Open the local address Vite prints. The four hash routes are `#home`, `#soundtrack`, `#book` and `#create`. For a clearly marked example, open `/?sample#book` on the development server. It is excluded from production. Nothing is submitted on a fresh install. Drafts remain in browser memory only and disappear when leaving the form.

**Add to a personal copy.** Set `INVITATION_CODE` in the project root's untracked `.env.local` and leave `VITE_SUBMIT_URL` empty. Run `npm run archive` and open `dist/index.html` in Chrome. Enter the code and select **Add to my copy**. This inserts the page immediately. Friend cards and trips work the same way. To remove an entry, open it and select **Remove from my copy**. Development mode also supports local additions through `npm run dev` or `Beyond Borders.command` on macOS, with a separate browser storage area.

The offline copy keeps additions in that browser's local storage and private file area. Small attachments can be stored inline when the file area is unavailable. Storage quotas apply. Moving the HTML file, switching browsers, clearing data or leaving private browsing can make those entries unavailable. They do not update the downloaded ZIP, sync to GitHub or transfer to a hosted site. Keep your original text and media. Use the hosted site to contribute to the shared collection.

The local archive contains a salted verifier for the offline invitation code. Anyone with the file could bypass this convenience check or guess codes offline. Keep the archive private and use a separate code on the Worker. Only deploy the regular CI build, which contains no offline verifier. Run `npm run archive` again to restore the editable offline reader after a regular build.

| Task | Command |
| --- | --- |
| Check formatting and TypeScript | `npm run lint` |
| Test schema, file limits, mock GitHub intake and publication copy | `npm test` |
| Validate all memories, generate the index, build and measure the site | `npm run build` |
| Serve the production output | `npm run preview` |
| Exercise real StPageFlip, mobile swipe, reduced motion and preview after building | `npx playwright install chromium` then `npm run test:browser` |
| Export the public collection and its reader | `npm run archive` with the system `zip` command installed |

Install from npm before deployment. Keep the resulting package lock with the source for reproducibility. The build uses [Vite](https://vite.dev/guide/), React, TypeScript and [Tailwind via PostCSS](https://tailwindcss.com/docs/installation/using-postcss). It embeds local Fontsource Caveat and Cormorant Garamond fonts and the [StPageFlip browser bundle](https://github.com/Nodlik/StPageFlip). React portals keep links, video and dialogs interactive. If packages are incomplete, a warning indicates a system font or simpler page turn. The browser test requires StPageFlip. A reduced-motion preference always switches to instant turns.

## Connect the live form

GitHub Pages serves the book. A separate Cloudflare Worker receives new pages, friend cards and travel plans. The invitation code stays on the Worker. An existing site with no upload connection needs the public Worker URL and a fresh Pages build. An already open tab will still have the previous build. Copy your text before refreshing.

**On macOS**, run [Connect Publishing.command](<Connect Publishing.command>) from the Git checkout with Node 24, npm and the GitHub CLI installed. Sign in as the GitHub account that owns the site. The tool reads the actual GitHub Pages URL. Paste an existing Worker address, or press Return for guided setup. The first-time setup asks before creating the private repository and installing its workflow. It also opens Cloudflare login and the GitHub fine-grained token forms. Make a separate token for each repository as described in the [private setup guide](private-template/README.md). Enter credentials only at the hidden Terminal prompts. The tool checks the endpoint before setting the public variables and starting the Pages workflow.

**Manual setup** is also available. Set `SITE_ORIGIN` on the Worker to the site's HTTPS origin. For a project hosted at `https://owner.github.io/project/`, use `https://owner.github.io`. Set `PRIVATE_REPO` to the actual private repository. After configuring the Worker and private publication workflow, open the public repository's **Settings → Secrets and variables → Actions → Variables**. Set `VITE_SUBMIT_URL` to the public Worker address ending in `/submit`. For a custom domain, set `SITE_ORIGIN` in the same GitHub variables list. Keep `DEPLOY_PAGES=true` and start **Actions → Build and publish the book → Run workflow** on main.

To check the Worker without sending a page, run the following with the actual public addresses.

```sh
VITE_SUBMIT_URL=https://inbox.owner.workers.dev/submit node scripts/check-publishing.ts https://owner.github.io
```

This checks the browser's preflight request and verifies that the Worker rejects an empty code. It cannot verify token permissions or a successful publication. Confirm the full flow with nonpersonal content in staging. The Pages workflow runs this check before a live deployment. If the check fails, the previous site stays online.

## Connect the two repositories

Use a separate directory for each working copy. These examples use placeholders. Replace `YOUR-OWNER` with your GitHub user or organisation. With an authenticated GitHub CLI, create empty repositories if they do not already exist.

```sh
gh repo create YOUR-OWNER/beyond-borders --public
gh repo create YOUR-OWNER/beyond-borders-submissions --private
```

1. Put the public project on `main` of **beyond-borders**. Include the hidden `.github` folder. Keep `dist`, ZIPs, environment files, private records and secrets out of the source. The public repository can include the empty private template.
2. Put only the **contents** of [private-template](private-template/README.md) on `main` of **beyond-borders-submissions**, including its own hidden `.github/workflows/review.yml`. The separate private template ZIP has the correct root. Keep the inbox private with Issues enabled. Limit write access in both repositories to trusted maintainers. Anyone who can change the public build can change what runs during review.
3. In public **Settings → Pages**, choose GitHub Actions. When ready to host the website, set the Actions repository variable `DEPLOY_PAGES` to `true`. Builds and tests run independently of this deployment setting. The [Pages workflow](.github/workflows/pages.yml) runs tests and deploys only `dist` on public main. Relative paths support project Pages URLs, e.g. `https://YOUR-OWNER.github.io/beyond-borders/`. Use **Run workflow** after changing an Actions variable.
4. Follow the [private setup and publication guide](private-template/README.md) for the Worker, invitation code, two limited tokens and private Actions variables. The Worker has no publication token. Set the public repository's Actions **variable** `VITE_SUBMIT_URL` to the Worker HTTPS address ending in `/submit`. Rebuild. For local staging, copy `.env.example` to `.env.local` and set the staging URL. Match the staging Worker's allowed origin to that exact development origin. Never send local tests to the live inbox.
5. Run the staging checklist in the private guide before distributing the code. Check narrow screens and real devices, swipe, keyboard focus, large text, system reduced motion, media playback, code rotation, invalid input and removal. Do not rely on a passing mock as evidence of working GitHub permissions or Cloudflare quotas.

## Daily use

**Friends & travel plans.** Open the link on Home or in the book. In Friends, select a pin or city name to filter the Polaroids. Search by name, city or country. Tap a photo to enlarge it. Friends can submit a city, their own funny photo, or both at `#create/friend`. A regular book page also appears in the list. Only a picture explicitly selected with **Use for friends** becomes a portrait. Each submission is separate because a shared invitation code cannot reliably identify people with the same name. Check the directory for duplicate cards.

**Planned visits.** In `#book/trips`, filter by destination or month. **Plan a visit** opens `#create/trip`. The optional month and brief note help people find a match. **I’d go too** starts a separate proposal with the same destination and month. Flexible plans appear in every month. Past months are hidden from the upcoming list but remain in public files. Remove old plans from the public repository when no longer needed. No precise itinerary, GPS access, account or chat is required.

The map is a stylised sketch with approximate city centres. The local list in `src/features/friends/cities.json` includes public-domain IANA zone.tab reference locations plus selected cities. A participant can explicitly search for more cities using [Open-Meteo](https://open-meteo.com/en/docs/geocoding-api) with data from [GeoNames](https://www.geonames.org/). Only the search text goes into this query. The selected name, country and coordinates rounded to two decimal places are saved with the submission. Verify the city and country before submitting.

**Invitation code.** Anyone with the live code can publish a memory, friend card or trip without waiting for approval. Share it privately and rotate it if leaked. Contributors should have permission from everyone shown or mentioned. Deploy the new private workflow, Worker and website together. Set the private Actions variable `SUBMISSION_OWNER` to the GitHub login that owns the Worker token.

**Music.** Edit the three entries in [public/playlists.json](public/playlists.json) and rebuild. Set `url` to the ordinary full `https://open.spotify.com/playlist/…` link. Set `invite` to a separate collaboration link for that playlist with a `pt` parameter, or a Spotify short link on `spotify.link`. Set `expires` to the UTC expiry supplied by the organiser, e.g. `2026-12-19T16:00:00Z`. Clear the invite and expiry to disable collaboration. The app checks URL shape and configured time. Only Spotify can confirm a short link's destination, revocation or actual expiry. All links in this file are public, including past versions. Loading an embed may contact Spotify. Songs on pages preserve title, artist and the canonical track link separately and never play automatically.

**Automatic publication.** The Worker checks the code and validates the submission. A new private snapshot and issue trigger publication. The contributor sees the new entry immediately. Other readers see it after the private build and GitHub Pages deployment succeed. Watch both workflows for failures, including the 750 MB limit. Earlier pending submissions and private correction requests cannot trigger the new workflow.

**Edits and deletion.** A published page has a private correction or removal request link. Verify the request with the person through a trusted channel, then change its public JSON or delete its entire directory. Remove unused media alongside edits. Rebuild and check Pages. Close the issue privately. Old commits, caches, forks, downloads and backups can retain copies. Never promise full erasure. Renew compromised invitation codes and replace expired credentials at their original secret stores.

## Storage and preservation

- Only public material belongs in `public/memories/<id>/`. The [schema](shared/schema.ts) requires an ID, UTC date, author name and at least one of a story, city, selected portrait or trip. Only records with stories make book pages. The portrait points to an existing image in that folder. Files are named `memory.json`, `photo-01.webp` through `photo-03.webp`, and `video.mp4`. Dates are set on receipt. All text is plain text. Extra files, duplicate paths and private fields fail validation. See [media limits and checks](docs/media.md).
- `npm run index` regenerates `public/memories.json` in date order. The build includes the index both as readable JSON and inside the reader for offline use. Binary media are stored once per page. The build checks the final tree against **750,000,000 bytes**, including the application. This guard cannot cap Git history, private storage or bandwidth. Replacing videos adds history even after deletion. Review [Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), [GitHub API limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) and [Worker limits](https://developers.cloudflare.com/workers/platform/limits/) periodically. Large uploads and private CI runs can consume free allowances. No paid storage or database is required by the code.
- For a snapshot, download the public repository from GitHub or clone it and keep a dated copy. Run `npm run archive` and copy the resulting ZIP to your backup location before making another export. It is recreated each time to avoid carrying removed pages forward. Do not commit the ZIP. Unzip and open `index.html` without network access, verify photos, clips and stories, and compare the index to the memory folders. Restore by copying only public memory folders and playlist configuration into a clean public checkout, then running the tests and build. Keep the private inbox and any private backup completely separate.
- Keep the original public source and the npm lock alongside the archive. For a future rebuild, restore that checkout, run `npm ci` with the saved lock and `npm run build`. Individual `memory.json` files and media remain useful even if the build tools or Spotify disappear.

*See you somewhere, sometime.*

## License

The application code and documentation are available under the [MIT License](LICENSE). Participants retain their rights to their stories, photographs, recordings and other personal contributions. Publication does not grant permission to reuse them. Third-party music, fonts, libraries and data retain their own licenses.
