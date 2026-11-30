import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { detectConflicts } from '../decisions/detect';

const resolver = new Resolver();

/** Jira stores descriptions as ADF (a JSON tree). This pulls out the plain text. */
function adfToText(node) {
  if (!node) {
    return '';
  }
  if (typeof node === 'string') {
    return node;
  }
  if (node.type === 'text') {
    return node.text || '';
  }
  const children = Array.isArray(node.content) ? node.content.map(adfToText).join(' ') : '';
  return children;
}

/**
 * Called by the issue panel. Reads the open issue, then looks for stored
 * decisions that relate to its summary and description.
 */
resolver.define('checkIssue', async ({ context }) => {
  const issueKey = context?.extension?.issue?.key;
  if (!issueKey) {
    return { error: 'This panel needs to be opened on a Jira issue.' };
  }

  const response = await api
    .asUser()
    .requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,description`);
  if (!response.ok) {
    console.log(`[DecisionGraph] could not read ${issueKey}: HTTP ${response.status}`);
    return { error: `Could not read the issue (HTTP ${response.status}).` };
  }

  const issue = await response.json();
  const summary = issue.fields?.summary || '';
  const description = adfToText(issue.fields?.description);

  const conflicts = await detectConflicts({ summary, description });
  console.log(
    `[DecisionGraph] checkIssue ${issueKey}: ${conflicts.length} match(es): ${conflicts
      .map((c) => `${c.id}(${c.level}, rule="${c.rule}")`)
      .join(', ')}`,
  );

  return { issueKey, summary, conflicts };
});

export const handler = resolver.getDefinitions();
