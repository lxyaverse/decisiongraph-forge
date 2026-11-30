# DecisionGraph: Owner on the card, and demo data (Nov 30, 2026)

Read `ANTIGRAVITY_TASKS.md` first for the project context. Everything in it still applies: environment, rules (no tokens or `contextToken` values in output, no `npm audit fix --force`, do not rename manifest keys, no em dashes, American English), and the report format.

Current state: tasks 1 to 7 of that file are done. Version 4.4.0 is deployed to `development` on `one-atlas-hnnn.atlassian.net`, with Jira and Confluence installed. `npm test` passes and `forge lint` is clean. The import (`@DecisionGraph Import decisions from Confluence.` in Rovo chat) produces one stored decision, `D-cf-3571735`, from the Confluence page "Decision Record: OAuth 2.0 Authentication Requirement" in space ENGS. The Jira issue panel on PLAT-33510 shows one conflict card with the correct rule and a Confluence source link.

The goal of today: make the demo convincing. This is for a hackathon submission and a video under 5 minutes.

## Task A: Owner on the card

The code already supports an optional `owner` (parsed from an `Owner:` line on the Confluence page, stored, and shown on the panel card). Verify it against real Confluence page storage, not only mocks.

1. Look at how `parseDecisionPage` and `storageToLines` in `src/decisions/import.js` would read a page that has the line `Owner: Authentication Team` as its own paragraph. Add a unit test that uses realistic Confluence storage XHTML (including `ac:adf-extension`, `ac:adf-node`, `ac:adf-fallback` and `ac:adf-attribute` elements, as on the existing OAuth page) and asserts `owner === 'Authentication Team'` and that the rule is unchanged.
2. Check the panel (`src/frontend/index.jsx`): the card must show `Owner: <name>` only when an owner exists, and nothing if it is missing.
3. Check the Rovo path: `search-decisions` should return `owner`, and the agent prompt in `manifest.yml` should include the owner in its reply format (`Owner: <owner if present>`). Update the prompt if it does not.
4. Run `npm test` and `forge lint`. If you changed anything that affects the deployed app, run `forge deploy -e development`, adding `--approve MAJOR_VERSION_RULE` only if it asks.

Do not edit the existing Confluence page yourself. The owner will add the line `Owner: Authentication Team` to the page, then re-run the import. Say so in your report.

Done when: tests pass, and you have told the owner exactly what line to add to the Confluence page and how to re-run the import.

## Task B: Demo data

The demo needs more than one decision, a few conflicting issues, and one clean issue, so the video shows both a warning and "no warning".

### B1. Design the content

Create `DEMO_DATA.md` in the project root. It must contain:

1. **Five decision pages** for Confluence space ENGS. Include the existing OAuth one only as a reference (do not recreate it). For four new ones, give the exact title and body, in this layout, which the importer reads:
   - Title: `Decision Record: <short name>`
   - A line: `Decision status: DECIDED`
   - A line: `Keywords: <comma separated terms>`
   - A line: `Owner: <team name>`
   - One sentence that states the rule and contains "must", "should", "never" or "always"
   - A short "Context" paragraph (2 or 3 sentences)
   Use four realistic engineering decisions, for example: PostgreSQL for new backend services, structured JSON logging, secrets stored in a vault and never in source control, and API versioning in the URL path. Keep each keyword list distinct, so one issue does not match every decision.
2. **Four Jira issues** for project PLAT (summary and description each):
   - Three that clearly clash with three different decisions.
   - One clean issue that touches none of them.
3. **An expected-results table:** for each issue, which decision card should appear and which should not.

### B2. Check the design against the real matching code

Do not guess. Read `src/decisions/store.js` (`tokenize`, `searchDecisions` scoring: keyword match 3, title match 2, rule or scope match 1) and `src/decisions/detect.js` (`conflict` when score is 3 or more, otherwise `related`; duplicates removed). Write a small Jest test or a Node script (not shipped in the app bundle) that loads your demo decisions and issues, runs `detectConflicts` against each issue with mocked storage, and prints the cards. Adjust the keywords and wording until:
- each conflicting issue shows the right decision as `conflict`,
- the clean issue shows no cards,
- no issue shows an unrelated decision.

Known limit, do not try to fix it today: matching is by keywords, so an issue that follows a rule can also be flagged. Write the demo issues so they clearly break the rules.

### B3. Create the content (only if you can do it safely)

If you have a browser tool and the owner is already signed in to `one-atlas-hnnn.atlassian.net`:
- Create the four new Confluence pages in space ENGS exactly as written in `DEMO_DATA.md`.
- Create the four Jira issues in project PLAT.
- Do not edit or delete any existing page or issue. Do not touch other spaces or projects.
- When Rovo asks "Please review", that is for the owner. Stop and tell the owner to run `@DecisionGraph Import decisions from Confluence.` (blue DecisionGraph agent) and click **Confirm selected**.

If you cannot use a signed-in browser, stop after B2 and give the owner the content ready to paste: one block per Confluence page, one block per Jira issue.

### B4. Verify (with the owner)

After the owner runs the import, ask them to open each of the four Jira issues, open the DecisionGraph panel (hexagon app-actions button above the description), and send you screenshots. Compare them with the expected-results table and fix keywords or wording where they differ. If the importer reads a page wrongly (for example, glued text, a wrong rule line), fix `src/decisions/import.js` and add a test with the real page storage text.

## Rules recap

- No tokens, passwords or `contextToken` values anywhere in your output.
- Small steps, `forge lint` after manifest changes, `npm test` after code changes.
- Anything that needs the Rovo or Jira UI that you cannot reach: stop and give the owner exact click steps.
- Report after each task: files changed, exact commands and results, what you verified and how, what you need from the owner.
