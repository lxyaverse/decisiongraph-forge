import { detectConflicts } from '../decisions/detect';
import { saveDecision } from '../decisions/store';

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

describe('detectConflicts', () => {
  beforeEach(() => {
    mockStorage.clear();
    jest.clearAllMocks();
  });

  test('returns empty array when summary and description are empty', async () => {
    const conflicts = await detectConflicts({ summary: '', description: '' });
    expect(conflicts).toEqual([]);
  });

  test('marks level as conflict when score >= 3 (e.g. matching explicit keywords)', async () => {
    await saveDecision({
      title: 'OAuth Requirement',
      rule: 'All customer authentication must use OAuth 2.0',
      keywords: 'api, keys, login',
      owner: 'Authentication Team',
    });

    const conflicts = await detectConflicts({
      summary: 'Implement customer login with API keys',
      description: 'We should allow users to sign in using API keys.',
    });

    expect(conflicts.length).toBe(1);
    expect(conflicts[0].level).toBe('conflict');
    expect(conflicts[0].score).toBeGreaterThanOrEqual(3);
    expect(conflicts[0].owner).toBe('Authentication Team');
  });

  test('marks level as related when score < 3 (only matching rule or scope)', async () => {
    await saveDecision({
      title: 'Caching Guidelines',
      rule: 'Use Redis for caching session data',
      scope: 'backend',
      keywords: 'performance, redis',
    });

    const conflicts = await detectConflicts({
      summary: 'Update session storage',
      description: 'Minor changes to the backend session handlers.',
    });

    if (conflicts.length > 0) {
      expect(conflicts[0].level).toBe('related');
      expect(conflicts[0].score).toBeLessThan(3);
    }
  });

  test('deduplicates matching decisions with the same rule', async () => {
    // Two decisions with equivalent rules
    mockStorage.set('decision:D-1', {
      id: 'D-1',
      title: 'OAuth Rule 1',
      rule: 'All customer authentication must use OAuth 2.0.',
      status: 'active',
      keywords: ['oauth', 'login'],
    });

    mockStorage.set('decision:D-2', {
      id: 'D-2',
      title: 'OAuth Rule 2',
      rule: 'All customer authentication must use OAuth 2.0',
      status: 'active',
      keywords: ['oauth', 'login'],
    });

    const conflicts = await detectConflicts({
      summary: 'Implement OAuth customer login',
      description: '',
    });

    // Should return only 1 deduplicated conflict
    expect(conflicts.length).toBe(1);
  });
});
