# DecisionGraph: tasks for Nov 29 and Nov 30, 2026

You are working in the Atlassian Forge app `decisiongraph-forge` (this folder). It is an entry for the Atlassian Codegeist 2026 hackathon on Devpost (deadline: December 22, 2026, 12:00 PM PT). The owner wants the app finished and submitted this week. You can run the terminal here, and the Forge CLI is already logged in on this machine.

## What the app does

DecisionGraph is organizational memory for architectural decisions.

Scenario: a company decides "All customer authentication must use OAuth 2.0" and records it in Confluence. Months later a new developer creates a Jira issue proposing API-key login. DecisionGraph warns them: the original decision, its source, and a recommendation to review before proceeding.

## Environment

- Windows, PowerShell. Node.js must be 22.x or 24.x (v26 breaks the Forge CLI). Check with `node -v` first.
- Forge CLI 16.x. Runtime in the manifest: `nodejs24.x`. UI Kit only (no Custom UI).
- Dev site: `one-atlas-hnnn.atlassian.net` (Jira, Confluence, Rovo). Environment: `development`.
- Confluence space with the real record: ENGS, page "Decision Record: OAuth 2.0 Authentication Requirement".
- An older site, `lxyaverse.atlassian.net`, also has the app installed. It has no Rovo. Ignore it unless told otherwise.

## Current state (already built and working)

- `src/decisions/store.js`: decision storage in Forge KVS (`@forge/kvs`), keyword search, `upsertDecision`.
- `src/decisions/detect.js`: scores a Jira issue's text against stored decisions (level `conflict` or `related`).
- `src/decisions/import.js`: NEW and NOT YET DEPLOYED. Reads Confluence pages titled "Decision Record ..." and saves them as decisions with id `D-cf-<pageId>`.
- `src/actions/index.js`: Rovo actions `record-decision`, `search-decisions`, `get-decision-context`, `import-confluence-decisions`.
- `src/resolvers/index.js`: `checkIssue` resolver (reads the issue with `api.asUser().requestJira`).
- `src/frontend/index.jsx`: the Jira issue panel. It shows "Potential architectural conflict" cards.
- `manifest.yml`: `jira:issuePanel`, `rovo:mcp`, `rovo:agent` (agent named DecisionGraph, 4 actions), `action` modules, scopes `read:confluence-content.all`, `read:jira-work`, `storage:app`.

Verified by the owner on Nov 29: the agent calls our actions (forge logs show `[DecisionGraph] record-decision called`, `search-decisions found 1 match`), and the panel on PLAT-33510 ("Implement customer login with API keys") shows the warning card. In Jira the panel is opened from the "app actions" (hexagon) button above the description.

## Known problems

1. `forge lint` currently reports 3 errors (2 auto-fixable) and 1 approval after the Confluence import was added. The details are not known yet. The approval is `MAJOR_VERSION_RULE` (scope change) and is expected.
2. Two copies of the OAuth decision are stored (recorded twice during testing), so the panel shows two identical cards.
3. The stored decision `D-bb2baba6` has no `sourceUrl`, so the card shows an id instead of the Confluence link.
4. Matching is keyword-based, so an issue that follows the rule can also be flagged. Known limit. Do not try to fix it today.

## Tasks, in order

### Task 1: make `forge lint` pass (Nov 29)

1. Run `forge lint` and read every error in full.
2. Fix each error by hand. Do NOT run `forge lint --fix` blindly. If you use it, review the diff afterwards and keep only changes that make sense.
3. The likely causes are the Confluence scope name or a missing scope for `requestConfluence` (`/wiki/rest/api/content/search`). Check the current required scope for that endpoint in the Atlassian Forge and Confluence REST docs. Do not guess scope names.
4. Re-run until the only remaining item is the `MAJOR_VERSION_RULE` approval.

Done when: lint shows 0 errors.

### Task 2: deploy and install (Nov 29)

1. `forge deploy -e development --approve MAJOR_VERSION_RULE`
2. `forge install --upgrade`: choose Jira and `one-atlas-hnnn.atlassian.net`. Approve the new scopes when asked.
3. If the installer offers Confluence as a separate product for this site, run `forge install` and add Confluence too.
4. Do not run `npm audit fix --force`. The npm peer-dependency warnings are normal.

Done when: the install says "Upgrade complete" and `forge deploy` succeeded.

### Task 3: verify the Confluence import (Nov 29)

1. In Rovo chat on the dev site, the owner sends: `@DecisionGraph Import decisions from Confluence.` If you have a browser tool and the owner is signed in, you may do this yourself. If not, stop and ask the owner to do it.
2. Run `forge logs -e development`. Expect `[DecisionGraph] import: N imported, M skipped`. When you report logs, remove any `contextToken` text.
3. Check what the parser extracted: `title`, `rule`, `keywords`, `sourceUrl`. The parser is `parseDecisionPage` in `src/decisions/import.js`. It was written from a screenshot of the page layout (a "Decision status" line, a "Keywords:" line, then the rule sentence), not from the real page storage format. If the extracted rule is wrong, fix the parser using the real page body, and add a unit test with that body.
4. Reload the issue panel on PLAT-33510. Expected: a warning card whose Source is a link to the Confluence page.

Done when: an imported decision with the correct rule and a Confluence link appears in the panel.

### Task 4: remove the duplicates (Nov 29 or 30)

1. Make `saveDecision` idempotent: if an active decision with the same normalized rule (lowercase, trimmed, punctuation removed) already exists, update it instead of adding a new one.
2. Remove the existing duplicates. Preferred way: the import should delete any stored non-imported decision (id not starting with `D-cf-`) whose normalized rule matches an imported one, since the Confluence page is the source of truth. Log what it removed.
3. In the panel, show each decision only once.

Done when: re-running the import twice leaves exactly one card for the OAuth decision.

### Task 5: owner on the card (Nov 30)

The original scenario shows "Owner: Authentication Team".

1. Add an optional `owner` field: an input on `record-decision`, a stored field, and an `Owner:` line parsed from the Confluence page (for example `Owner: Authentication Team`).
2. Show "Owner" on the panel card when present.
3. Update the Confluence page "Decision Record: OAuth 2.0 Authentication Requirement" with an `Owner: Authentication Team` line only if the owner asks. Do not edit Confluence content on your own.

Done when: re-importing shows the owner on the card.

### Task 6: tests (Nov 30)

Add Jest (devDependency) and unit tests for: `tokenize`, `parseDecisionPage`, `storageToLines`, scoring in `searchDecisions`, `detectConflicts` levels, and dedupe. Mock `@forge/kvs` and `@forge/api`. Add an `npm test` script. Tests must pass.

### Task 7: README for Devpost (Nov 30)

Write `README.md` with: the problem, the OAuth scenario, architecture (Jira panel, Rovo agent, rovo:mcp, Forge KVS, Confluence import), setup and install steps, how to demo it in under 5 minutes, known limits (keyword matching, development environment), and the Forge and Rovo features used. American English. Do not use em dashes.

## Rules

- Never print, store or paste API tokens, passwords or `contextToken` values. Do not commit `.env` files or secrets.
- Do not run `forge login` with a token unless the owner asks; the CLI is already logged in.
- Make small changes and run `forge lint` after each manifest change.
- Keep UI Kit, runtime `nodejs24.x`, and the existing key names in `manifest.yml` (changing a module key can remove the installed module).
- Anything that needs the Rovo or Jira web UI and you cannot reach it: stop and give the owner exact click steps.
- Do not delete files in this project. Do not touch `lxyaverse.atlassian.net`.
- Write in plain American English. No em dashes in text you write.

## Report back after each task

1. What you changed (file names).
2. The exact commands you ran and whether they succeeded.
3. What you verified and how (log lines with tokens removed, or a screenshot).
4. Anything you need from the owner.
