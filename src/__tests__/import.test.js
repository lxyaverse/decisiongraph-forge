import { storageToLines, parseDecisionPage, importConfluenceDecisions } from '../decisions/import';
import api from '@forge/api';
import { saveDecision } from '../decisions/store';

const mockStorage = new Map();

jest.mock('@forge/api', () => ({
  __esModule: true,
  default: {
    asUser: jest.fn().mockReturnThis(),
    requestConfluence: jest.fn(),
  },
  route: (strings, ...values) => strings.reduce((acc, str, i) => acc + str + (values[i] || ''), ''),
}));

jest.mock('@forge/kvs', () => ({
  WhereConditions: {
    beginsWith: (prefix) => ({ condition: 'BEGINS_WITH', values: [prefix] }),
  },
  kvs: {
    get: jest.fn(async (key) => mockStorage.get(key)),
    set: jest.fn(async (key, value) => {
      mockStorage.set(key, value);
    }),
    delete: jest.fn(async (key) => {
      mockStorage.delete(key);
    }),
    query: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      cursor: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      getMany: jest.fn(async () => {
        const results = [];
        for (const [key, value] of mockStorage.entries()) {
          if (key.startsWith('decision:')) {
            results.push({ key, value });
          }
        }
        return { results, nextCursor: null };
      }),
    })),
  },
}));

describe('storageToLines', () => {
  test('converts Confluence storage XHTML to trimmed lines', () => {
    const html = `
      <p>Decision status: <ac:structured-macro ac:name="status"><ac:parameter ac:name="title">DECIDED</ac:parameter></ac:structured-macro></p>
      <p>Owner: Authentication Team</p>
      <p>Keywords: oauth, authentication, security</p>
      <p>All customer authentication must use OAuth 2.0.</p>
    `;
    const lines = storageToLines(html);
    expect(lines).toContain('Decision status: DECIDED');
    expect(lines).toContain('Owner: Authentication Team');
    expect(lines).toContain('Keywords: oauth, authentication, security');
    expect(lines).toContain('All customer authentication must use OAuth 2.0.');
  });

  test('decodes HTML entities properly', () => {
    const html = '<p>Service A &amp; Service B &gt; 10 &lt; 20 &quot;quoted&quot;</p>';
    const lines = storageToLines(html);
    expect(lines[0]).toBe('Service A & Service B > 10 < 20 "quoted"');
  });
});

describe('parseDecisionPage', () => {
  test('parses title, status, keywords, owner and rule sentence', () => {
    const title = 'Decision Record: OAuth 2.0 Authentication Requirement';
    const html = `
      <p>Decision status: DECIDED</p>
      <p>Owner: Authentication Team</p>
      <p>Keywords: oauth, login, auth</p>
      <p>All customer authentication must use OAuth 2.0.</p>
    `;

    const parsed = parseDecisionPage(title, html);
    expect(parsed.title).toBe('OAuth 2.0 Authentication Requirement');
    expect(parsed.status).toBe('DECIDED');
    expect(parsed.keywords).toBe('oauth, login, auth');
    expect(parsed.owner).toBe('Authentication Team');
    expect(parsed.rule).toBe('All customer authentication must use OAuth 2.0.');
  });

  test('handles page without explicit Owner gracefully', () => {
    const title = 'Decision Record: Database Selection';
    const html = `
      <p>Decision status: DECIDED</p>
      <p>Keywords: postgresql, database</p>
      <p>All new backend services must use PostgreSQL.</p>
    `;

    const parsed = parseDecisionPage(title, html);
    expect(parsed.owner).toBeNull();
    expect(parsed.rule).toBe('All new backend services must use PostgreSQL.');
  });

  test('parses realistic Confluence storage XHTML containing ADF extension, node, fallback, and attribute elements', () => {
    const title = 'Decision Record: OAuth 2.0 Authentication Requirement';
    const realisticHtml = `
      <p>
        <ac:adf-extension>
          <ac:adf-node type="status">
            <ac:adf-attribute key="text">DECIDED</ac:adf-attribute>
            <ac:adf-attribute key="color">green</ac:adf-attribute>
          </ac:adf-node>
          <ac:adf-fallback>
            <ac:structured-macro ac:name="status">
              <ac:parameter ac:name="title">DECIDED</ac:parameter>
            </ac:structured-macro>
          </ac:adf-fallback>
        </ac:adf-extension>
      </p>
      <p>Decision status: DECIDED</p>
      <p>Owner: Authentication Team</p>
      <p>Keywords: oauth, authentication, login</p>
      <p>All customer authentication must use OAuth 2.0.</p>
      <p>Context: Customer accounts require modern token-based security standards.</p>
    `;

    const parsed = parseDecisionPage(title, realisticHtml);
    expect(parsed.title).toBe('OAuth 2.0 Authentication Requirement');
    expect(parsed.status).toBe('DECIDED');
    expect(parsed.keywords).toBe('oauth, authentication, login');
    expect(parsed.owner).toBe('Authentication Team');
    expect(parsed.rule).toBe('All customer authentication must use OAuth 2.0.');
  });
});

describe('importConfluenceDecisions', () => {
  beforeEach(() => {
    mockStorage.clear();
    jest.clearAllMocks();
  });

  test('imports pages and removes existing non-imported duplicates with matching rules', async () => {
    // Existing non-imported manual record
    const manual = await saveDecision({
      title: 'Manual OAuth Record',
      rule: 'All customer authentication must use OAuth 2.0',
      keywords: 'oauth, auth',
    });
    expect(mockStorage.has(`decision:${manual.id}`)).toBe(true);

    api.requestConfluence.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        _links: { base: 'https://site.atlassian.net' },
        results: [
          {
            id: '3571735',
            title: 'Decision Record: OAuth 2.0 Authentication Requirement',
            _links: { webui: '/wiki/spaces/ENGS/pages/3571735' },
            body: {
              storage: {
                value: `
                  <p>Decision status: DECIDED</p>
                  <p>Owner: Authentication Team</p>
                  <p>Keywords: oauth, authentication</p>
                  <p>All customer authentication must use OAuth 2.0.</p>
                `,
              },
            },
          },
        ],
      }),
    });

    const result = await importConfluenceDecisions();
    expect(result.imported.length).toBe(1);
    expect(result.imported[0].id).toBe('D-cf-3571735');
    expect(result.removed.length).toBe(1);
    expect(result.removed[0].id).toBe(manual.id);

    // Old manual record should be deleted from storage
    expect(mockStorage.has(`decision:${manual.id}`)).toBe(false);
    // New Confluence-imported decision should exist
    expect(mockStorage.has('decision:D-cf-3571735')).toBe(true);
    const stored = mockStorage.get('decision:D-cf-3571735');
    expect(stored.owner).toBe('Authentication Team');
  });

  test('handles search API failure gracefully', async () => {
    api.requestConfluence.mockResolvedValueOnce({
      ok: false,
      status: 500,
    });

    const result = await importConfluenceDecisions();
    expect(result.error).toContain('Could not search Confluence (HTTP 500).');
  });
});

describe('storageToLines with Confluence ADF blocks', () => {
  it('drops hidden attributes and the duplicate fallback copy', () => {
    const html =
      '<ac:adf-extension><ac:adf-node type="panel"><ac:adf-attribute key="panel-type">note</ac:adf-attribute>' +
      '<ac:adf-content><p>All customer authentication must use OAuth 2.0.</p></ac:adf-content></ac:adf-node>' +
      '<ac:adf-fallback><div class="panel"><p>All customer authentication must use OAuth 2.0.</p></div></ac:adf-fallback></ac:adf-extension>' +
      '<p>Decision status: <ac:adf-node type="status"><ac:adf-attribute key="text">DECIDED</ac:adf-attribute>' +
      '<ac:adf-attribute key="local-id">f1f919d59faf786082aa406e</ac:adf-attribute></ac:adf-node></p>';
    const lines = storageToLines(html);
    expect(lines).toContain('All customer authentication must use OAuth 2.0.');
    expect(lines.filter((l) => l.includes('OAuth 2.0')).length).toBe(1);
    expect(lines.join(' ')).not.toMatch(/f1f919d59faf786082aa406e/);
    expect(lines.join(' ')).toMatch(/Decision status: DECIDED/);
  });
});

describe('storageToLines block boundaries', () => {
  it('does not glue the next heading onto a callout sentence', () => {
    const html =
      '<ac:adf-extension><ac:adf-node type="panel"><ac:adf-content>All customer authentication must use OAuth 2.0.</ac:adf-content></ac:adf-node></ac:adf-extension>' +
      '<h2>Requirement</h2><p>This page records a decision.</p>';
    const lines = storageToLines(html);
    expect(lines).toContain('All customer authentication must use OAuth 2.0.');
    expect(lines).toContain('Requirement');
  });
});
