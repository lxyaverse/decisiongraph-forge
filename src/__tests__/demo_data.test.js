import { detectConflicts } from '../decisions/detect';

const mockStorage = new Map();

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

describe('Demo Data Architectural Conflict Matching', () => {
  beforeAll(() => {
    mockStorage.clear();

    const decisions = [
      {
        id: 'D-cf-3571735',
        title: 'OAuth 2.0 Authentication Requirement',
        rule: 'All customer authentication must use OAuth 2.0.',
        keywords: ['oauth', 'authentication', 'login'],
        owner: 'Authentication Team',
        scope: 'all',
        status: 'active',
        sourceUrl: 'https://one-atlas-hnnn.atlassian.net/wiki/spaces/ENGS/pages/3571735',
      },
      {
        id: 'D-cf-10001',
        title: 'PostgreSQL Primary Database',
        rule: 'All new backend services must use PostgreSQL for relational and transactional data.',
        keywords: ['postgresql', 'mongodb', 'database', 'datastore'],
        owner: 'Data Platform Team',
        scope: 'backend',
        status: 'active',
        sourceUrl: 'https://one-atlas-hnnn.atlassian.net/wiki/spaces/ENGS/pages/10001',
      },
      {
        id: 'D-cf-10002',
        title: 'Structured JSON Logging Standard',
        rule: 'All production application services must output logs in structured JSON format.',
        keywords: ['logging', 'logstash', 'format', 'telemetry'],
        owner: 'Observability Team',
        scope: 'all',
        status: 'active',
        sourceUrl: 'https://one-atlas-hnnn.atlassian.net/wiki/spaces/ENGS/pages/10002',
      },
      {
        id: 'D-cf-10003',
        title: 'Secrets Management in Vault',
        rule: 'All application secrets and credentials must be stored in HashiCorp Vault and never committed to source control or configuration files.',
        keywords: ['vault', 'credentials', 'secrets', 'tokens'],
        owner: 'Security Operations Team',
        scope: 'all',
        status: 'active',
        sourceUrl: 'https://one-atlas-hnnn.atlassian.net/wiki/spaces/ENGS/pages/10003',
      },
      {
        id: 'D-cf-10004',
        title: 'REST Endpoint Path Versioning',
        rule: 'All public endpoints must declare the major release version inside the URL path.',
        keywords: ['versioning', 'restapi', 'uri', 'routing'],
        owner: 'API Architecture Team',
        scope: 'all',
        status: 'active',
        sourceUrl: 'https://one-atlas-hnnn.atlassian.net/wiki/spaces/ENGS/pages/10004',
      },
    ];

    for (const d of decisions) {
      mockStorage.set(`decision:${d.id}`, d);
    }
  });

  test('Existing Issue PLAT-33510 clashes with OAuth decision', async () => {
    const conflicts = await detectConflicts({
      summary: 'Implement customer login with API keys',
      description: 'We should allow users to sign in using API keys.',
    });
    console.log('PLAT-33510 conflicts:', conflicts.map(c => ({ id: c.id, title: c.title, score: c.score, matchedTerms: c.matchedTerms })));

    expect(conflicts.length).toBe(1);
    expect(conflicts[0].id).toBe('D-cf-3571735');
    expect(conflicts[0].level).toBe('conflict');
    expect(conflicts[0].owner).toBe('Authentication Team');
  });

  test('Demo Issue 1 (MongoDB) clashes with PostgreSQL decision and no other', async () => {
    const conflicts = await detectConflicts({
      summary: 'Provision MongoDB datastore for order history',
      description: 'We plan to store purchase records in MongoDB rather than traditional tables. Please set up the document cluster.',
    });
    console.log('Issue 1 (MongoDB) conflicts:', conflicts.map(c => ({ id: c.id, title: c.title, score: c.score, matchedTerms: c.matchedTerms })));

    expect(conflicts.length).toBe(1);
    expect(conflicts[0].id).toBe('D-cf-10001');
    expect(conflicts[0].title).toBe('PostgreSQL Primary Database');
    expect(conflicts[0].level).toBe('conflict');
    expect(conflicts[0].owner).toBe('Data Platform Team');
  });

  test('Demo Issue 2 (Plain text logs) clashes with Structured JSON Logging decision and no other', async () => {
    const conflicts = await detectConflicts({
      summary: 'Switch service log output to plain text format',
      description: 'Raw text lines are easier to inspect during local debugging. Configure the logger to bypass structured format requirements.',
    });
    console.log('Issue 2 (Logging) conflicts:', conflicts.map(c => ({ id: c.id, title: c.title, score: c.score, matchedTerms: c.matchedTerms })));

    expect(conflicts.length).toBe(1);
    expect(conflicts[0].id).toBe('D-cf-10002');
    expect(conflicts[0].title).toBe('Structured JSON Logging Standard');
    expect(conflicts[0].level).toBe('conflict');
    expect(conflicts[0].owner).toBe('Observability Team');
  });

  test('Demo Issue 3 (Store credentials in repo) clashes with Vault decision and no other', async () => {
    const conflicts = await detectConflicts({
      summary: 'Commit third-party service credentials to repo config',
      description: 'To simplify deployment, save payment gateway access credentials and tokens in the repository configuration file instead of vault.',
    });
    console.log('Issue 3 (Vault) conflicts:', conflicts.map(c => ({ id: c.id, title: c.title, score: c.score, matchedTerms: c.matchedTerms })));

    expect(conflicts.length).toBe(1);
    expect(conflicts[0].id).toBe('D-cf-10003');
    expect(conflicts[0].title).toBe('Secrets Management in Vault');
    expect(conflicts[0].level).toBe('conflict');
    expect(conflicts[0].owner).toBe('Security Operations Team');
  });

  test('Demo Issue 4 (Checkout button accessibility) is clean and matches no decisions', async () => {
    const conflicts = await detectConflicts({
      summary: 'Improve shopping cart checkout button accessibility',
      description: 'Update the mobile checkout button styling to meet WCAG contrast guidelines and improve screen reader announcements.',
    });

    expect(conflicts.length).toBe(0);
  });
});
