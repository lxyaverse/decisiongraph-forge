/**
 * Rovo actions / MCP tools for DecisionGraph.
 *
 * Each exported function below is declared in manifest.yml as an `action`
 * (with typed inputs) and is also listed under the `rovo:mcp` module, so a
 * Rovo agent or an external MCP client can call it.
 *
 * Forge calls each handler with (payload, context):
 *  - payload: the action inputs, e.g. { query: "mongodb" }
 *  - context: information about the invocation (site, user, etc.)
 */
import { getDecision, saveDecision, searchDecisions } from '../decisions/store';
import { importConfluenceDecisions } from '../decisions/import';

/** Tool: record-decision. Saves a new engineering decision. */
export async function recordDecision(payload) {
  console.log(`[DecisionGraph] record-decision called: "${payload?.title}"`);
  const decision = await saveDecision({
    title: payload.title,
    rule: payload.rule,
    scope: payload.scope,
    keywords: payload.keywords,
    sourceUrl: payload.sourceUrl,
    owner: payload.owner,
  });
  return { message: `Recorded decision ${decision.id}.`, decision };
}

/** Tool: search-decisions. Finds active decisions related to a topic. */
export async function searchDecisionsAction(payload) {
  console.log(`[DecisionGraph] search-decisions called: "${payload?.query}"`);
  const matches = await searchDecisions(payload.query);
  console.log(`[DecisionGraph] search-decisions found ${matches.length} match(es): ${matches.map((m) => m.decision.id).join(', ')}`);
  return {
    count: matches.length,
    decisions: matches.map(({ decision, score, matched }) => ({
      id: decision.id,
      title: decision.title,
      rule: decision.rule,
      scope: decision.scope,
      sourceUrl: decision.sourceUrl,
      owner: decision.owner,
      relevanceScore: score,
      matchedTerms: matched,
    })),
  };
}

/** Tool: get-decision-context. Returns one full decision with its evidence. */
export async function getDecisionContext(payload) {
  console.log(`[DecisionGraph] get-decision-context called: ${payload?.decisionId}`);
  const decision = await getDecision(payload.decisionId);
  if (!decision) {
    return { found: false, message: `No decision found with id ${payload.decisionId}.` };
  }
  return { found: true, decision };
}

/** Tool: import-confluence-decisions. Saves "Decision Record" pages as decisions. */
export async function importConfluenceDecisionsAction(payload) {
  console.log(`[DecisionGraph] import-confluence-decisions called (space: ${payload?.spaceKey || 'all'})`);
  return importConfluenceDecisions({ spaceKey: payload?.spaceKey });
}
