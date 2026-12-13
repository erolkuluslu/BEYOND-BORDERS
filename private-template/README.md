# Beyond Borders · Private inbox

Keep this repository **private**. Anyone with the live invitation code can publish new entries automatically. Use a separate live code from the one used for offline archives. Corrections and removals create private issues only.

## One-time setup

1. Use two new repositories with `main` as default. Replace `YOUR-OWNER/beyond-borders` (public) and `YOUR-OWNER/beyond-borders-submissions` (private) everywhere with your actual names. Put the app in the public repository. Put just the **contents** of `private-template/`, including `.github/workflows/review.yml`, at the private repository root. Enable Issues and Actions there. Keep write access limited to the organiser. Never make this inbox public.
2. In the private repository's **Settings → Secrets and variables → Actions**, create repository variables `PUBLIC_REPO` (e.g. `YOUR-OWNER/beyond-borders`) and `SUBMISSION_OWNER` (the GitHub login that owns the Worker's submission token). Create a repository secret `PUBLICATION_TOKEN`. Use a fine-grained GitHub token limited to the public repository, **Contents read/write** only plus mandatory Metadata read. It must allow ordinary pushes to main. Enable GitHub Pages from GitHub Actions on the public side.
3. Create a different fine-grained token `SUBMISSION_TOKEN` limited to the private repository with **Contents read/write** and **Issues read/write** plus mandatory Metadata read. Grant neither token Actions or Workflows write access. Keep both short-lived and rotate before expiry. The Worker never gets publication access. The workflow's built-in token reads private files and comments on issues. Never put secrets into a `VITE_*` variable, the website or a checked-in file.
4. In the public checkout edit `worker/wrangler.jsonc`. Use the real private repository and the precise website origin (e.g. `https://YOUR-OWNER.github.io`, no path or trailing slash). Choose an unused numeric rate limiter namespace ID in your Cloudflare account. Pick a random, hard-to-guess invitation code using printable ASCII. Run these commands in the public project after installing dependencies. Enter secrets only at the prompts.

```sh
npx wrangler@4 login
npx wrangler@4 secret put SUBMISSION_TOKEN --config worker/wrangler.jsonc
npx wrangler@4 secret put INVITATION_CODE --config worker/wrangler.jsonc
npx wrangler@4 deploy --config worker/wrangler.jsonc
```

Connect the website to the deployed Worker route `https://YOUR-WORKER.workers.dev/submit`. Share the invitation code privately. POST uses multipart FormData, a JSON string named `submission`, a field per media filename, and the `X-Invitation-Code` header. The browser supplies Content-Length. The Worker requires an exact origin and applies six attempts per minute per connecting IP at each Cloudflare location, including invalid codes. This approximate limit can affect shared Wi-Fi. An origin check alone cannot establish identity. No IP or code enters the stored content.

## Automatic publication

- Install the workflow before deploying the matching Worker and frontend. When the Worker accepts a new entry it writes a `direct/memory-…` branch and opens a private issue titled `Publish memory-<uuid> <full-sha>`. Set `SUBMISSION_OWNER` to the login creating these issues. Older installations can reuse `REVIEW_OWNER` if it is the same login. Only an issue opened by that account for the exact snapshot can start publication.
- The workflow verifies the branch, validates the files and builds the combined site under the storage cap. It pushes only the single new memory folder to public main, then closes the issue. GitHub Pages deploys the updated collection. Existing `pending/` branches and old review issues stay private.
- Watch Actions in both repositories. The initial receipt confirms intake. Check for an open issue or a direct branch before asking anyone to retry. If the private build fails, fix the problem and rerun it while the issue is open. If the public folder already exists, check the Pages build instead. Remove completed private branches when no longer needed.
- **Corrections or removals** require identity verification through an existing trusted channel. Edit only the approved public JSON or remove the entire public memory directory on main. Check the build and redeploy. Close the private request when complete. Never copy request details into a public commit. Deletion cannot recall downloads, history, forks or caches. For sensitive material, consider history cleanup and GitHub Support.

## Verification before inviting friends

Use separate staging credentials and synthetic content. Test invalid and valid codes, a correction and a removal. Confirm that only valid new entries trigger publication, and that mismatched snapshots, incorrect issue authors and oversize builds fail safely. Verify the resulting public folder, Pages deployment and archive. Remove test content afterwards.

The size guard covers the deployed files, not private or Git history. Every submission consumes GitHub API calls and private Actions minutes. Set spending limits, monitor quotas and test Worker CPU and memory limits with a full-size clip. Avoid retry loops. See the [Cloudflare rate limiter](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/), [GitHub Git data API](https://docs.github.com/en/rest/git) and [workflow events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows).
