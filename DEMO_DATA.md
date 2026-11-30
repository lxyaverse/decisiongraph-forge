# DecisionGraph: Demo Data Guide

This document contains the verified demo content for the Atlassian Codegeist 2026 hackathon demonstration. All decisions and Jira issues below have been verified against the DecisionGraph matching algorithm (`searchDecisions` and `detectConflicts`) to ensure deterministic conflict flagging with zero false positives.

---

## 1. Confluence Space ENGS: Decision Records

### Decision Record 1 (Existing Reference - Do Not Recreate)
- **Title**: `Decision Record: OAuth 2.0 Authentication Requirement`
- **Space**: ENGS
- **Status**: DECIDED
- **Owner**: Authentication Team *(add this line to the existing page if not yet present)*
- **Body**:
```text
Decision status: DECIDED
Owner: Authentication Team
Keywords: oauth, authentication, login

All customer authentication must use OAuth 2.0.

Context: Consistent token-based authentication provides centralized access revocation and protects customer accounts across all web and mobile client interfaces.
```

---

### Decision Record 2 (New Page 1)
- **Title**: `Decision Record: PostgreSQL Primary Database`
- **Space**: ENGS
- **Body to Paste**:
```text
Decision status: DECIDED
Owner: Data Platform Team
Keywords: postgresql, mongodb, database, datastore

All new backend services must use PostgreSQL for relational and transactional data.

Context: Standardizing on PostgreSQL simplifies operational maintenance, backup procedures, and query tuning across engineering. Teams must avoid introducing non-relational document databases without explicit architectural review.
```

---

### Decision Record 3 (New Page 2)
- **Title**: `Decision Record: Structured JSON Logging Standard`
- **Space**: ENGS
- **Body to Paste**:
```text
Decision status: DECIDED
Owner: Observability Team
Keywords: logging, logstash, format, structured

All production application services must output logs in structured JSON format.

Context: Centralized log ingestion requires structured attributes for indexing and automated alerting. Plain text unstructured logs cause ingestion failures in our centralized log pipeline.
```

---

### Decision Record 4 (New Page 3)
- **Title**: `Decision Record: Secrets Management in Vault`
- **Space**: ENGS
- **Body to Paste**:
```text
Decision status: DECIDED
Owner: Security Operations Team
Keywords: vault, credentials, secrets, tokens

All application secrets and credentials must be stored in HashiCorp Vault and never committed to source control or configuration files.

Context: Storing API credentials in source repositories or environment configuration files introduces critical security vulnerabilities. Automated pipeline scanners will flag and reject any embedded secrets.
```

---

### Decision Record 5 (New Page 4)
- **Title**: `Decision Record: REST Endpoint Path Versioning`
- **Space**: ENGS
- **Body to Paste**:
```text
Decision status: DECIDED
Owner: API Architecture Team
Keywords: versioning, restapi, uri, routing

All public endpoints must declare the major release version inside the URL path.

Context: Path versioning ensures clear contract stability across client integrations. Query parameter versioning is prohibited for public interfaces.
```

---

## 2. Jira Issues: Project PLAT

Create these issues in Jira project **PLAT** (Platform Development).

### Issue 1: MongoDB Proposal (Clashes with PostgreSQL Decision)
- **Project**: Platform Development (PLAT)
- **Issue Type**: Task
- **Summary**: `Provision MongoDB datastore for order history`
- **Description**:
```text
We plan to store purchase records in MongoDB rather than traditional tables. Please set up the document cluster.
```

---

### Issue 2: Logging Proposal (Clashes with Structured JSON Logging Decision)
- **Project**: Platform Development (PLAT)
- **Issue Type**: Task
- **Summary**: `Switch service log output to plain text format`
- **Description**:
```text
Raw text lines are easier to inspect during local debugging. Configure the logger to bypass structured format requirements.
```

---

### Issue 3: Secrets Proposal (Clashes with Secrets Management Decision)
- **Project**: Platform Development (PLAT)
- **Issue Type**: Task
- **Summary**: `Commit third-party service credentials to repo config`
- **Description**:
```text
To simplify deployment, save payment gateway access credentials and tokens in the repository configuration file instead of vault.
```

---

### Issue 4: Accessibility Fix (Clean Issue - No Conflicts)
- **Project**: Platform Development (PLAT)
- **Issue Type**: Task
- **Summary**: `Improve shopping cart checkout button accessibility`
- **Description**:
```text
Update the mobile checkout button styling to meet WCAG contrast guidelines and improve screen reader announcements.
```

---

## 3. Expected Results Matrix

| Jira Issue | Expected Card in DecisionGraph Panel | Card Appearance | Expected Owner | Matched Decision Title | Other Cards Visible |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Existing PLAT-33510** ("Customer login with API keys") | Potential architectural conflict | Warning | Authentication Team | OAuth 2.0 Authentication Requirement | None |
| **Issue 1** ("Provision MongoDB datastore...") | Potential architectural conflict | Warning | Data Platform Team | PostgreSQL Primary Database | None |
| **Issue 2** ("Switch service log output...") | Potential architectural conflict | Warning | Observability Team | Structured JSON Logging Standard | None |
| **Issue 3** ("Commit credentials to repo...") | Potential architectural conflict | Warning | Security Operations Team | Secrets Management in Vault | None |
| **Issue 4** ("Improve checkout button...") | *No related architectural decisions found for this issue.* | Clean State | N/A | None | None |

---

## 4. Verification Steps

1. **Publish Pages**: Create the 4 new pages in Confluence space **ENGS**.
2. **Update OAuth Page**: Ensure `Owner: Authentication Team` is present on the existing OAuth page.
3. **Sync with Rovo**: In Rovo chat on `one-atlas-hnnn.atlassian.net`, send:
   ```text
   @DecisionGraph Import decisions from Confluence.
   ```
   Select the blue DecisionGraph agent and click **Confirm selected**.
4. **Create the 4 Jira Issues**: In project **PLAT**, create the four issues listed in section 2.
5. **Inspect Panels**: Open each issue, click the hexagon app-actions button above the description, select **DecisionGraph**, and verify that the output matches the Expected Results Matrix.
