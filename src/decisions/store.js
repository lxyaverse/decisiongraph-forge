/**
 * Decision store (Phase 1: Decision Memory)
 *
 * Saves and finds engineering decisions using Forge Key-Value Storage (kvs).
 * Each decision is one record stored under the key "decision:<id>".
 *
 * Notes for readers new to Forge:
 *  - kvs is only available in backend functions (not in the UI), and needs
 *    the "storage:app" scope in manifest.yml.
 *  - kvs.get() is strongly consistent; kvs.query() is eventually consistent,
 *    so a decision saved a moment ago may not show up in search right away.
 */
import { kvs, WhereConditions } from '@forge/kvs';

const KEY_PREFIX = 'decision:';
const PAGE_SIZE = 100; // records fetched per query call
const MAX_PAGES = 5; // safety cap: at most 500 decisions scanned per search

// Words that carry no meaning for matching ("the", "use", ...).
const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'in', 'is',
  'it', 'of', 'on', 'or', 'that', 'the', 'to', 'use', 'using', 'with', 'must',
  'should', 'new', 'all', 'not', 'without',
]);

/** Lowercases text and splits it into unique, meaningful words. */
export function tokenize(text) {
  const words = String(text || '')
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .map((word) => word.replace(/^\.+|\.+$/g, ''))
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word));
  return [...new Set(words)];
}

/** Normalizes a rule for comparison: lowercase, trimmed, punctuation removed. */
export function normalizeRule(rule) {
  return String(rule || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Checks if two rules represent the same architectural decision by comparing
 * normalized strings, compact forms (handling spacing variations), and token overlap.
 */
export function isDuplicateRule(ruleA, ruleB) {
  if (!ruleA || !ruleB) return false;
  const normA = normalizeRule(ruleA);
  const normB = normalizeRule(ruleB);
  if (normA === normB) return true;

  // Handle spacing differences around numbers and symbols, e.g. "oauth 20" vs "oauth20"
  const compactA = normA.replace(/\s+/g, '');
  const compactB = normB.replace(/\s+/g, '');
  if (compactA === compactB) return true;

  const tokensA = tokenize(ruleA);
  const tokensB = tokenize(ruleB);
  if (tokensA.length === 0 || tokensB.length === 0) return false;

  const setB = new Set(tokensB);
  const intersection = tokensA.filter((t) => setB.has(t));
  const union = new Set([...tokensA, ...tokensB]);
  const similarity = intersection.length / union.size;
  if (similarity >= 0.5) return true;

  const setA = new Set(tokensA);
  const subsetOf = (sub, superSet) => sub.length >= 2 && sub.every((t) => superSet.has(t));
  if (subsetOf(tokensA, setB) || subsetOf(tokensB, setA)) return true;

  return false;
}

/** Turns "a, b, c" (or an array) into a clean array of lowercase keywords. */
function normalizeKeywords(keywords) {
  const list = Array.isArray(keywords) ? keywords : String(keywords || '').split(',');
  return [...new Set(list.map((k) => String(k).trim().toLowerCase()).filter(Boolean))];
}

/**
 * Creates and saves a new decision, or updates an existing active decision
 * if one with the same normalized rule already exists. Returns the saved record.
 */
export async function saveDecision({ title, rule, scope, keywords, sourceUrl, owner, createdBy }) {
  if (!title || !rule) {
    throw new Error('Both "title" and "rule" are required to record a decision.');
  }

  const allDecisions = await listDecisions();
  const existing = allDecisions.find(
    (d) => d.status === 'active' && isDuplicateRule(d.rule, rule),
  );

  if (existing) {
    const updated = {
      ...existing,
      title: String(title).trim(),
      rule: String(rule).trim(),
      scope: scope ? String(scope).trim() : existing.scope || 'all',
      keywords: keywords ? normalizeKeywords(keywords) : existing.keywords,
      sourceUrl: sourceUrl ? String(sourceUrl).trim() : existing.sourceUrl,
      owner: owner !== undefined ? (owner ? String(owner).trim() : null) : (existing.owner || null),
      updatedAt: new Date().toISOString(),
    };
    await kvs.set(`${KEY_PREFIX}${existing.id}`, updated);
    return updated;
  }

  const id = `D-${crypto.randomUUID().slice(0, 8)}`;
  const decision = {
    id,
    title: String(title).trim(),
    rule: String(rule).trim(),
    scope: scope ? String(scope).trim() : 'all',
    keywords: normalizeKeywords(keywords),
    sourceUrl: sourceUrl ? String(sourceUrl).trim() : null,
    owner: owner ? String(owner).trim() : null,
    status: 'active', // later: 'proposed' | 'superseded'
    createdBy: createdBy || null,
    createdAt: new Date().toISOString(),
  };

  await kvs.set(`${KEY_PREFIX}${id}`, decision);
  return decision;
}

/**
 * Saves a decision under a fixed id (used by the Confluence import), so running
 * the import again updates the same record instead of adding a duplicate.
 */
export async function upsertDecision({ id, title, rule, scope, keywords, sourceUrl, owner }) {
  const existing = await kvs.get(`${KEY_PREFIX}${id}`);
  const decision = {
    id,
    title: String(title).trim(),
    rule: String(rule).trim(),
    scope: scope ? String(scope).trim() : 'all',
    keywords: normalizeKeywords(keywords),
    sourceUrl: sourceUrl ? String(sourceUrl).trim() : null,
    owner: owner !== undefined ? (owner ? String(owner).trim() : null) : (existing?.owner || null),
    status: 'active',
    createdBy: existing?.createdBy || null,
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await kvs.set(`${KEY_PREFIX}${id}`, decision);
  return decision;
}

/** Deletes a stored decision by id. */
export async function deleteDecision(id) {
  await kvs.delete(`${KEY_PREFIX}${id}`);
}

/** Fetches one decision by id, or null if it does not exist. */
export async function getDecision(id) {
  const record = await kvs.get(`${KEY_PREFIX}${id}`);
  return record || null;
}

/** Reads every stored decision (bounded by MAX_PAGES * PAGE_SIZE). */
export async function listDecisions() {
  const decisions = [];
  let cursor;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    let query = kvs
      .query()
      .where('key', WhereConditions.beginsWith(KEY_PREFIX))
      .limit(PAGE_SIZE);
    if (cursor) {
      query = query.cursor(cursor);
    }
    const { results, nextCursor } = await query.getMany();
    decisions.push(...results.map((entry) => entry.value));
    if (!nextCursor) {
      break; // no more pages
    }
    cursor = nextCursor;
  }
  return decisions;
}

/**
 * Finds active decisions related to a free-text query.
 * Scoring is simple on purpose: how many query words appear in the decision,
 * with explicit keywords and the title counting more than the rule text.
 */
export async function searchDecisions(queryText, limit = 5) {
  const queryWords = tokenize(queryText);
  if (queryWords.length === 0) {
    return [];
  }

  const decisions = await listDecisions();
  const scored = decisions
    .filter((decision) => decision.status === 'active')
    .map((decision) => {
      const keywordSet = new Set(decision.keywords.flatMap(tokenize));
      const titleSet = new Set(tokenize(decision.title));
      const ruleSet = new Set(tokenize(`${decision.rule} ${decision.scope}`));

      let score = 0;
      const matched = [];
      for (const word of queryWords) {
        if (keywordSet.has(word)) {
          score += 3;
          matched.push(word);
        } else if (titleSet.has(word)) {
          score += 2;
          matched.push(word);
        } else if (ruleSet.has(word)) {
          score += 1;
          matched.push(word);
        }
      }
      return { decision, score, matched };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit);
}
