#!/bin/zsh
# Run from the project checkout. No tokens or invitation codes in arguments.
set -eu
set -o pipefail
umask 077
cd -- "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export GH_HOST=github.com
export GH_PAGER=cat
unset GH_DEBUG
function stop_setup() { print -ru2 -- "$1"; exit 1; }
function confirm_step() {
  local answer
  read -r "answer?$1 [y/N] "
  [[ "$answer" == [Yy] ]] || stop_setup "Stopped before this step."
}
for program in gh node npm npx git; do
  command -v "$program" >/dev/null || stop_setup "Please install $program first."
done
node -e 'process.exit(Number(process.versions.node.split(".")[0])>=24?0:1)' || stop_setup "Please install Node.js 24 or later."
print 'Beyond Borders · Connect publishing'
print 'Keep your current draft open in its own tab. This tool never sends a memory.'
repo=$(git remote get-url origin | sed -E 's#^(https://github.com/|git@github.com:)##; s/\.git$//')
[[ "$repo" =~ '^[a-zA-Z0-9-]+/[a-zA-Z0-9_.-]+$' ]] || stop_setup 'Open this tool in the GitHub project folder.'
if ! gh auth status --hostname github.com >/dev/null 2>&1; then
  gh auth login --hostname github.com --web --git-protocol https
fi
owner=$(gh api user --jq '.login')
[[ "${repo%%/*}" == "$owner" ]] || stop_setup "Sign in to GitHub as the owner of $repo first."
[[ "$(gh api "repos/$repo" --jq '.visibility')" == public ]] || stop_setup 'The website repository must be public.'
site=$(gh api "repos/$repo/pages" --jq '.html_url') || stop_setup 'Could not read the Pages site. Verify Pages is enabled for GitHub Actions.'
origin=$(node -e 'const u=new URL(process.argv[1]); if(u.protocol!=="https:")process.exit(1);console.log(u.origin)' "$site")
print "Website: $site"
print "Public repository: $repo"
existing=$(gh variable get VITE_SUBMIT_URL --repo "$repo" --json value --jq '.value' 2>/dev/null || true)
if [[ -n "$existing" ]]; then print 'A Worker URL is already configured. Type "use" to recheck it.'; fi
read -r 'endpoint?Paste your Worker URL, or press Return to set up Cloudflare: '
if [[ "$endpoint" == use ]]; then endpoint="$existing"; fi
if [[ -z "$endpoint" ]]; then
  inbox="$owner/beyond-borders-submissions"
  workflow='.github/workflows/review.yml'
  print "Submissions use the private repository $inbox. The public website runs on $origin."
  if ! gh api "repos/$inbox" --silent 2>/dev/null; then
    confirm_step "Create $inbox as a private GitHub repository?"
    gh repo create "$inbox" --private --add-readme --disable-wiki
  fi
  [[ "$(gh api "repos/$inbox" --jq '[.visibility,.default_branch,(.has_issues | tostring)] | join("/")')" == 'private/main/true' ]] || stop_setup 'The inbox must be private, with Issues enabled and a main branch.'
  remote_hash=$(gh api "repos/$inbox/contents/$workflow" --jq '.sha' 2>/dev/null || true)
  template="private-template/$workflow"
  if [[ -z "$remote_hash" ]]; then
    confirm_step "Install the automatic publication workflow on $inbox/main? Anyone with the live code can publish."
    if ! gh auth status --hostname github.com 2>&1 | grep -q workflow; then
      gh auth refresh --hostname github.com --scopes workflow
    fi
    base64 < "$template" | tr -d '\n' | gh api --method PUT "repos/$inbox/contents/$workflow" -f message='Install automatic publication for Beyond Borders' -F content=@- --silent
    remote_hash=$(gh api "repos/$inbox/contents/$workflow" --jq '.sha')
  fi
  [[ "$remote_hash" == "$(git hash-object "$template")" ]] || stop_setup "The private workflow differs from this checkout. Review it before changing credentials."
  # GitHub can take a moment to register a newly added workflow.
  for attempt in {1..10}; do
    workflows=$(gh api "repos/$inbox/actions/workflows" --jq '.total_count')
    [[ "$workflows" == 0 ]] || break
    sleep 3
  done
  [[ "$workflows" == 1 ]] || stop_setup 'Review the workflows in the inbox before granting publication access.'
  confirm_step "Configure publication for $repo and deploy the beyond-borders-inbox Worker to your Cloudflare account?"
  [[ -f node_modules/zod/package.json ]] || npm install --ignore-scripts --no-audit --no-fund
  wrangler=(npx --yes wrangler@4)
  print 'Approve the Cloudflare Wrangler connection in your browser, then come back here.'
  "${wrangler[@]}" login
  "${wrangler[@]}" whoami
  print "Create two separate fine-grained GitHub tokens, each restricted to ONE repository."
  print 'Enter them only in these hidden Terminal prompts. Never put them into the website or chat.'
  print 'For each form choose "Only select repositories", check permissions and choose an expiration date.'
  print 'Click Generate token, copy it, then paste it here with Command+V and press Return. Typing stays invisible.'
  token_form="https://github.com/settings/personal-access-tokens/new?target_name=$owner&contents=write"
  print "1. Publication token: $repo only. Contents: Read and write."
  open "$token_form&name=Beyond+Borders+Publication"
  read -rs 'publisher?Publication token: '; print
  [[ "$publisher" == github_pat_* ]] || stop_setup 'A fine-grained token is required.'
  print "2. Submission token: $inbox only. Contents and Issues: Read and write."
  open "$token_form&name=Beyond+Borders+Submissions&issues=write"
  read -rs 'intake?Submission token: '; print
  [[ "$intake" == github_pat_* && "$intake" != "$publisher" ]] || stop_setup 'Use a separate fine-grained token.'
  [[ "$(GH_TOKEN="$intake" gh api "repos/$inbox" --jq '.visibility')" == private ]] || stop_setup 'The submission token cannot read the private inbox.'
  [[ "$(GH_TOKEN="$intake" gh api user --jq '.login')" == "$owner" ]] || stop_setup 'Use an inbox token owned by the account running this setup.'
  print 'Choose a new invitation code for friends. Anyone with this code can publish publicly.'
  print 'Use 1–128 printable ASCII characters without spaces. Do not reuse a password or a token.'
  read -rs 'invite?Live invitation code (hidden): '; print
  [[ "$invite" != github_pat_* ]] || stop_setup 'Never use a GitHub token as an invitation code.'
  [[ "$invite" =~ '^[!-~]{1,128}$' ]] || stop_setup 'Enter a code without spaces, using printable ASCII.'
  gh variable set PUBLIC_REPO --repo "$inbox" --body "$repo"
  gh variable set SUBMISSION_OWNER --repo "$inbox" --body "$owner"
  print -rn -- "$publisher" | gh secret set PUBLICATION_TOKEN --repo "$inbox"
  unset publisher
  # Wrangler reads a private, short-lived file. Never place secrets in the repository.
  secrets_dir=$(mktemp -d)
  trap 'rm -f -- "$secrets_dir/worker.json"; rmdir -- "$secrets_dir"' EXIT
  printf '%s\n%s\n' "$intake" "$invite" | node -e 'const [SUBMISSION_TOKEN,INVITATION_CODE]=require("fs").readFileSync(0,"utf8").split("\n");process.stdout.write(JSON.stringify({SUBMISSION_TOKEN,INVITATION_CODE}))' > "$secrets_dir/worker.json"
  unset invite intake
  print 'If Cloudflare asks for a workers.dev subdomain, choose a unique name, such as your GitHub username.'
  "${wrangler[@]}" deploy --config worker/wrangler.jsonc --var "SITE_ORIGIN:$origin" --var "PRIVATE_REPO:$inbox" --secrets-file "$secrets_dir/worker.json"
  rm -f -- "$secrets_dir/worker.json"
  read -r 'endpoint?Paste the https://...workers.dev URL printed by Cloudflare: '
fi
[[ -n "$endpoint" ]] || stop_setup 'A public Worker URL is required.'
until checked=$(VITE_SUBMIT_URL="$endpoint" node scripts/check-publishing.ts "$site"); do
  print 'A new Worker may take a minute to become available. Wait a minute before retrying.'
  read -r 'retry_url?Press Return to retry, paste a corrected Worker URL, or type q to stop: '
  [[ "$retry_url" != q ]] || stop_setup 'Run setup again with this Worker URL to finish connecting Pages.'
  if [[ -n "$retry_url" ]]; then endpoint="$retry_url"; fi
done
endpoint="$checked"
print "Checked the upload endpoint $endpoint for $origin."
confirm_step "Use this Worker for the public site and rebuild $repo on GitHub Pages?"
gh variable set VITE_SUBMIT_URL --repo "$repo" --body "$endpoint"
gh variable set SITE_ORIGIN --repo "$repo" --body "$origin"
gh variable set DEPLOY_PAGES --repo "$repo" --body true
before=$(gh run list -R "$repo" -w pages.yml --event workflow_dispatch -b main -L 1 --json databaseId --jq '.[0].databaseId // empty')
gh workflow run pages.yml --repo "$repo" --ref main
for i in {1..20}; do
  sleep 3
  run=$(gh run list -R "$repo" -w pages.yml --event workflow_dispatch -b main -L 1 --json databaseId --jq '.[0].databaseId // empty')
  if [[ -n "$run" && "$run" != "$before" ]]; then
    gh run watch "$run" -R "$repo" --compact --exit-status
    print "Pages deployment completed. Open the new edition in a fresh tab. Keep the old tab open to copy your draft."
    open "${site%/}/#create"
    exit 0
  fi
done
stop_setup "Check the deployment at https://github.com/$repo/actions"
