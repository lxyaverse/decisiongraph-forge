/**
 * Conflict detection (Phase 2)
 *
 * Compares the text of a Jira issue with the stored decisions and returns the
 * decisions that look related. This is keyword matching on purpose: it finds
 * decisions worth a human look. It does not judge whether the issue really
 * breaks the rule (an issue that follows OAuth 2.0 would match too).
 *
 * level "conflict": strong match (an explicit decision keyword was found).
 * level "related": weaker match (words only appear in the title or rule).
 */
import { isDuplicateRule, searchDecisions } from './store';

const CONFLICT_SCORE = 3;

export async function detectConflicts({ summary, description }) {
  const text = `${summary || ''} ${description || ''}`.trim();
  if (!text) {
    return [];
  }

  const matches = await searchDecisions(text, 5);
  const uniqueMatches = [];

  for (const match of matches) {
    const { decision } = match;
    const isDup = uniqueMatches.some(
      (m) => m.decision.id === decision.id || isDuplicateRule(m.decision.rule, decision.rule),
    );
    if (isDup) {
      continue;
    }
    uniqueMatches.push(match);
  }

  return uniqueMatches.map(({ decision, score, matched }) => ({
    id: decision.id,
    title: decision.title,
    rule: decision.rule,
    scope: decision.scope,
    sourceUrl: decision.sourceUrl,
    owner: decision.owner,
    createdBy: decision.createdBy,
    matchedTerms: matched,
    score,
    level: score >= CONFLICT_SCORE ? 'conflict' : 'related',
  }));
}
