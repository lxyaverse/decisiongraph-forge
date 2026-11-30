/**
 * Confluence import (Phase 2)
 *
 * Finds Confluence pages whose title starts with "Decision Record" and saves
 * each one as a decision in Forge storage, so decisions only need to be
 * written once (in Confluence). Re-running the import updates the same
 * records, it does not create duplicates (the id is built from the page id).
 */
import api, { route } from '@forge/api';
import {
  deleteDecision,
  isDuplicateRule,
  listDecisions,
  normalizeRule,
  tokenize,
  upsertDecision,
} from './store';

const MAX_PAGES = 25;
const INACTIVE_STATUSES = ['PROPOSED', 'DRAFT', 'SUPERSEDED', 'REJECTED', 'DEPRECATED'];

function decodeEntities(text) {
  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

/** Turns Confluence storage-format XHTML into plain text, one block per line. */
export function storageToLines(html) {
  // Confluence stores rich blocks (callouts, status lozenges) twice: the real
  // block (with hidden attributes such as ids) and a fallback copy. Keep one.
  const noFallback = String(html || '')
    .replace(/<ac:adf-fallback>[\s\S]*?<\/ac:adf-fallback>/g, '')
    .replace(
      /<ac:adf-node[^>]*type="status"[^>]*>[\s\S]*?<ac:adf-attribute key="text">([^<]*)<\/ac:adf-attribute>[\s\S]*?<\/ac:adf-node>/g,
      ' $1 ',
    )
    .replace(/<ac:adf-attribute[^>]*>[\s\S]*?<\/ac:adf-attribute>/g, '');
  const withStatus = noFallback.replace(
    /<ac:structured-macro[^>]*ac:name="status"[^>]*>[\s\S]*?<ac:parameter ac:name="title">([^<]*)<\/ac:parameter>[\s\S]*?<\/ac:structured-macro>/g,
    ' $1 ',
  );
  const text = withStatus
    .replace(/<ac:parameter[\s\S]*?<\/ac:parameter>/g, '')
    .replace(/<h[1-6][^>]*>/g, '\n$&')
    .replace(
      /<\/(p|li|h[1-6]|tr|div|ac:rich-text-body|ac:task-body|ac:adf-content|ac:adf-node|ac:adf-extension|ac:structured-macro)>/g,
      '\n',
    )
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<[^>]+>/g, '');
  return decodeEntities(text)
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .map((line) => line.replace(/^(.{15,}?)\s*\1$/, '$1'))
    .filter(Boolean);
}

/** Reads title, status, keywords, owner and the rule sentence out of one page. */
export function parseDecisionPage(title, html) {
  const lines = storageToLines(html);
  const joined = lines.join('\n');

  const statusMatch = joined.match(/decision status:\s*([A-Za-z]+)/i);
  const status = statusMatch ? statusMatch[1].toUpperCase() : 'DECIDED';

  const keywordLine = lines.find((line) => /^keywords:/i.test(line));
  const keywords = keywordLine ? keywordLine.replace(/^keywords:/i, '').trim() : '';

  const ownerLine = lines.find((line) => /^owner:/i.test(line));
  const owner = ownerLine ? ownerLine.replace(/^owner:/i, '').trim() : null;

  const candidates = lines.filter(
    (line) =>
      line.length > 15 &&
      !/^(decision status|keywords|owner|status|requirement|scope|context)\b/i.test(line) &&
      !line.endsWith(':'),
  );
  const rule =
    candidates.find((line) => /\b(must|should|shall|will|never|always)\b/i.test(line)) ||
    candidates[0] ||
    title;

  const cleanTitle = title.replace(/^decision record:?\s*/i, '').trim() || title;
  return {
    title: cleanTitle,
    rule,
    keywords: keywords || tokenize(`${cleanTitle} ${rule}`).slice(0, 6).join(', '),
    owner: owner || null,
    status,
  };
}

/** Imports every "Decision Record" page the current user can see. */
export async function importConfluenceDecisions({ spaceKey } = {}) {
  const cql = spaceKey
    ? `type = page AND title ~ "Decision Record" AND space = "${spaceKey}"`
    : 'type = page AND title ~ "Decision Record"';

  const response = await api
    .asUser()
    .requestConfluence(
      route`/wiki/rest/api/content/search?cql=${cql}&expand=body.storage&limit=${MAX_PAGES}`,
    );
  if (!response.ok) {
    console.log(`[DecisionGraph] Confluence search failed: HTTP ${response.status}`);
    return { error: `Could not search Confluence (HTTP ${response.status}).` };
  }

  const data = await response.json();
  const base = data._links?.base || '';
  const imported = [];
  const skipped = [];
  const removed = [];

  const existingStored = await listDecisions();
  console.log(
    `[DecisionGraph] import: ${existingStored.length} stored decision(s) currently in KVS:`,
    JSON.stringify(existingStored.map((s) => ({ id: s.id, rule: s.rule }))),
  );

  for (const page of data.results || []) {
    if (!/^decision record/i.test(page.title)) {
      continue;
    }
    const parsed = parseDecisionPage(page.title, page.body?.storage?.value);
    if (INACTIVE_STATUSES.includes(parsed.status)) {
      skipped.push({ title: page.title, reason: `status is ${parsed.status}` });
      continue;
    }
    const decision = await upsertDecision({
      id: `D-cf-${page.id}`,
      title: parsed.title,
      rule: parsed.rule,
      keywords: parsed.keywords,
      sourceUrl: `${base}${page._links?.webui || ''}`,
      owner: parsed.owner,
    });
    imported.push({ id: decision.id, title: decision.title, rule: decision.rule });

    // Confluence is the source of truth: remove any non-imported stored duplicate with the same rule
    for (const stored of existingStored) {
      if (!stored.id.startsWith('D-cf-') && isDuplicateRule(stored.rule, parsed.rule)) {
        await deleteDecision(stored.id);
        console.log(
          `[DecisionGraph] import removed duplicate decision ${stored.id}: "${stored.title}" (rule: "${stored.rule}")`,
        );
        removed.push({ id: stored.id, title: stored.title });
      }
    }
  }

  console.log(
    `[DecisionGraph] import: ${imported.length} imported, ${skipped.length} skipped, ${removed.length} duplicates removed`,
  );
  return { imported, skipped, removed };
}
