import {
  tokenize,
  normalizeRule,
  isDuplicateRule,
  saveDecision,
  upsertDecision,
  getDecision,
  deleteDecision,
  searchDecisions,
} from '../decisions/store';
import { kvs } from '@forge/kvs';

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

describe('tokenize', () => {
  beforeEach(() => {
    mockStorage.clear();
    jest.clearAllMocks();
  });

  test('lowercases and splits text into unique words', () => {
    const tokens = tokenize('OAuth 2.0 Authentication OAuth');
    expect(tokens).toEqual(['oauth', '2.0', 'authentication']);
  });

  test('removes stop words', () => {
    const tokens = tokenize('All services must use PostgreSQL and not MongoDB without approval');
    expect(tokens).toContain('services');
    expect(tokens).toContain('postgresql');
    expect(tokens).toContain('mongodb');
    expect(tokens).toContain('approval');
    expect(tokens).not.toContain('all');
    expect(tokens).not.toContain('must');
    expect(tokens).not.toContain('use');
    expect(tokens).not.toContain('and');
    expect(tokens).not.toContain('not');
    expect(tokens).not.toContain('without');
  });

  test('handles empty or null inputs', () => {
    expect(tokenize('')).toEqual([]);
    expect(tokenize(null)).toEqual([]);
    expect(tokenize(undefined)).toEqual([]);
  });
});

describe('normalizeRule and isDuplicateRule', () => {
  test('normalizeRule lowercases, trims, and strips punctuation', () => {
    expect(normalizeRule('All customer authentication must use OAuth 2.0.'))
      .toBe('all customer authentication must use oauth 20');
  });

  test('isDuplicateRule recognizes identical and punctuation-different rules', () => {
    const r1 = 'All customer authentication must use OAuth 2.0.';
    const r2 = 'All customer authentication must use OAuth 2.0';
    expect(isDuplicateRule(r1, r2)).toBe(true);
  });

  test('isDuplicateRule handles spacing variations like OAuth2.0 vs OAuth 2.0', () => {
    const r1 = 'All customer authentication must use OAuth 2.0';
    const r2 = 'All customer authentication must use OAuth2.0';
    expect(isDuplicateRule(r1, r2)).toBe(true);
  });

  test('isDuplicateRule detects high token overlap duplicates', () => {
    const r1 = 'All customer authentication must use OAuth 2.0';
    const r2 = 'Customer authentication must use OAuth 2.0';
    expect(isDuplicateRule(r1, r2)).toBe(true);
  });

  test('isDuplicateRule distinguishes truly different decisions', () => {
    const r1 = 'All customer authentication must use OAuth 2.0';
    const r2 = 'All new backend services must use PostgreSQL';
    expect(isDuplicateRule(r1, r2)).toBe(false);
  });
});

describe('Decision storage and scoring in searchDecisions', () => {
  beforeEach(() => {
    mockStorage.clear();
    jest.clearAllMocks();
  });

  test('saveDecision saves a new decision and is idempotent for duplicates', () => {
    return (async () => {
      const d1 = await saveDecision({
        title: 'OAuth Requirement',
        rule: 'All customer authentication must use OAuth 2.0.',
        keywords: 'oauth, login, auth',
        owner: 'Authentication Team',
      });

      expect(d1.id).toMatch(/^D-/);
      expect(d1.owner).toBe('Authentication Team');
      expect(mockStorage.size).toBe(1);

      // Save duplicate rule
      const d2 = await saveDecision({
        title: 'OAuth 2.0 Updated',
        rule: 'All customer authentication must use OAuth 2.0',
        keywords: 'oauth, login, auth',
        owner: 'Core Auth',
      });

      // Should update existing rather than creating a second key
      expect(d2.id).toBe(d1.id);
      expect(d2.title).toBe('OAuth 2.0 Updated');
      expect(d2.owner).toBe('Core Auth');
      expect(mockStorage.size).toBe(1);
    })();
  });

  test('deleteDecision removes an entry from kvs', async () => {
    const d = await saveDecision({
      title: 'PostgreSQL',
      rule: 'All new services must use PostgreSQL',
    });
    expect(mockStorage.size).toBe(1);

    await deleteDecision(d.id);
    expect(mockStorage.size).toBe(0);
  });

  test('searchDecisions scores keywords (+3), title (+2), and rule (+1)', async () => {
    // Decision 1 matches on keyword (3) and title (2) = 5
    await saveDecision({
      title: 'OAuth 2.0 Service',
      rule: 'Customer login requirements',
      keywords: 'authentication',
    });

    // Decision 2 matches only on rule (1)
    await saveDecision({
      title: 'Service Architecture',
      rule: 'Service authentication guidelines',
      keywords: 'database',
    });

    const results = await searchDecisions('authentication');
    expect(results.length).toBe(2);
    // Highest score first
    expect(results[0].score).toBe(3); // from keyword
    expect(results[1].score).toBe(1); // from rule
    expect(results[0].score).toBeGreaterThan(results[1].score);
  });

  test('searchDecisions returns empty array for empty query', async () => {
    const results = await searchDecisions('');
    expect(results).toEqual([]);
  });
});
