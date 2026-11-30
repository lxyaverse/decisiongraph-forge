# DecisionGraph

DecisionGraph is organizational memory for architectural decisions in Atlassian Cloud. It connects architecture decision records stored in Confluence with daily engineering planning in Jira, using an interactive Jira issue panel and an Atlassian Rovo agent.

## The Problem

Engineering organizations make critical architectural decisions every week: authentication standards, database choices, caching policies, and API versioning rules. These decisions are typically written down in Confluence or shared in Slack channels, and then forgotten.

Months later, new engineers or distributed teams propose implementations in Jira that directly violate past decisions. Code gets built, pull requests get opened, and architectural debt accumulates because knowledge remains buried in static documents.

DecisionGraph solves this by bringing organizational decisions directly to where work is planned in Jira, automatically flagging potential architectural conflicts before code is written.

## The OAuth Scenario

1. **Decision Made**: The architecture team decides: *"All customer authentication must use OAuth 2.0."* This is recorded in Confluence with status DECIDED and owned by the Authentication Team.
2. **Conflicting Work Proposed**: A developer creates a Jira issue titled *"Implement customer login with API keys"*.
3. **DecisionGraph Intervenes**: When the developer or tech lead opens the DecisionGraph panel on the issue, DecisionGraph detects the architectural conflict, highlights the rule, displays the owner ("Authentication Team"), and provides a direct link to the Confluence decision record with a clear recommendation: *"Review the proposed implementation before proceeding."*
4. **Interactive Rovo Assistance**: The team can query `@DecisionGraph` in Rovo chat or via MCP tools to check plans, search existing architectural rules, or import new decisions from Confluence.

## Architecture

DecisionGraph combines Jira, Confluence, Forge, and Rovo:

- **Jira Issue Panel (`jira:issuePanel`)**: Built with native Forge UI Kit (`@forge/react`), displaying warning cards for conflicts and informational cards for related architectural decisions directly inside Jira issues.
- **Rovo Agent (`rovo:agent`)**: A conversational AI agent named DecisionGraph that protects organizational decisions in Rovo chat, answers developer queries, and guides decision compliance.
- **Rovo MCP Server (`rovo:mcp`)**: Exposes backend capabilities as tools:
  - `record-decision`: Records or updates architectural decisions with idempotency and ownership tracking.
  - `search-decisions`: Performs keyword and relevance scoring over active decisions.
  - `get-decision-context`: Retrieves full decision metadata including source links and scope.
  - `import-confluence-decisions`: Automatically reads Confluence pages titled "Decision Record..." via CQL search and syncs them into Forge storage.
- **Forge Key-Value Storage (`@forge/kvs`)**: High-performance backend persistence with query capabilities, supporting deduplication, rule normalization, and fast retrieval.
- **Confluence Content Search (`search:confluence`, `read:confluence-content.all`)**: Integrates directly with Confluence REST API to parse XHTML storage format into structured decision records.

## Features Used

- **Forge Runtime**: Node.js 24 (`nodejs24.x`)
- **Forge UI Kit**: `@forge/react` and `@forge/bridge`
- **Forge Storage**: `@forge/kvs`
- **Rovo Extensibility**: `rovo:agent`, `rovo:mcp`, and Forge actions
- **Atlassian REST APIs**: Jira 3 REST API and Confluence REST API (`/wiki/rest/api/content/search`)

## Setup and Installation

### Prerequisites

- Node.js 22.x or 24.x (`node -v`)
- Forge CLI 16.x or newer (`npm install -g @forge/cli`)
- Atlassian Cloud site with Jira, Confluence, and Rovo

### Installation Steps

1. Navigate to the repository:
   ```bash
   cd decisiongraph-forge
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Deploy to the development environment:
   ```bash
   forge deploy -e development
   ```

4. Install the app on your Atlassian site:
   ```bash
   # Install to Jira
   forge install -p Jira -s your-site.atlassian.net -e development

   # Install to Confluence
   forge install -p Confluence -s your-site.atlassian.net -e development
   ```

5. Verify that both products show up to date:
   ```bash
   forge install list
   ```

## 5-Minute Demo Walkthrough

1. **Confluence Decision Record**:
   - In Confluence, create or open a page titled `Decision Record: OAuth 2.0 Authentication Requirement` in your engineering space (for example, ENGS).
   - Add status `DECIDED`, `Owner: Authentication Team`, `Keywords: oauth, authentication, login`, and rule text: `All customer authentication must use OAuth 2.0.`

2. **Sync Decisions via Rovo**:
   - Open Rovo chat in Jira or Confluence.
   - Message `@DecisionGraph Import decisions from Confluence.`
   - DecisionGraph calls `import-confluence-decisions`, parses the page, syncs the record, and cleans up any old duplicates.

3. **Check Proposed Work in Jira**:
   - Open a Jira issue proposing conflicting work, such as `PLAT-33510: Implement customer login with API keys`.
   - Click the hexagon app actions icon above the issue description and select **DecisionGraph**.
   - DecisionGraph surfaces a **Potential architectural conflict** card showing:
     - **Decision**: OAuth 2.0 Authentication Requirement
     - **Rule**: All customer authentication must use OAuth 2.0.
     - **Owner**: Authentication Team
     - **Source**: Clickable link to the Confluence decision page
     - **Recommendation**: Review the proposed implementation before proceeding.

4. **Interactive Chat Verification**:
   - In Rovo chat, ask: `@DecisionGraph Can we use API keys for customer authentication?`
   - DecisionGraph invokes `search-decisions`, finds the OAuth 2.0 requirement, and warns you about the conflict before you write any code.

## Running Tests

Unit tests cover tokenization, storage scoring, rule normalization, deduplication, XHTML storage parsing, and conflict detection:

```bash
npm test
```

## Known Limits

- **Keyword and Relevance Matching**: Conflict scoring uses token frequency and keyword relevance. An issue discussing how to migrate to OAuth 2.0 may also be flagged as related or conflicting, prompting human review.
- **Development Environment**: Forge app versioning and permissions are configured for development and hackathon evaluation environments.
