import {
  buildOptions,
  canonicalId,
  deckPoolSize,
  generateDeck,
  generateQuestion,
  poolSize,
} from './math-question.generator';
import type { MathOperation, MathQuestion } from '../models/topic.model';

const OPERATIONS: MathOperation[] = ['addition', 'subtraction', 'multiplication', 'division'];

/**
 * Run up to `count` fresh questions and return them. Small pools (45
 * multiplication facts, 81 division facts) are sampled exhaustively.
 */
function sampleQuestions(operation: MathOperation, count: number): MathQuestion[] {
  const limit = Math.min(count, poolSize(operation));
  const seen = new Set<string>();
  const questions: MathQuestion[] = [];
  while (questions.length < limit) {
    const question = generateQuestion(operation, seen);
    expect(question).not.toBeNull();
    seen.add(question!.id);
    questions.push(question!);
  }
  expect(questions.length).toBe(limit);
  return questions;
}

/** Shared invariants every generated question must satisfy. */
function expectValidQuestion(question: MathQuestion): void {
  expect(question.options.length).toBe(4);
  expect(new Set(question.options).size).toBe(4); // all unique
  expect(question.options).toContain(question.answer);
  expect(question.options.filter(o => o === question.answer).length).toBe(1); // exactly one correct
  for (const option of question.options) {
    expect(option).toBeGreaterThanOrEqual(1);
    expect(option).toBeLessThanOrEqual(100);
  }
}

describe('question ranges and answers', () => {
  it('addition: operands in 1-50, sum at most 100', () => {
    for (const q of sampleQuestions('addition', 200)) {
      expect(q.a).toBeGreaterThanOrEqual(1);
      expect(q.a).toBeLessThanOrEqual(50);
      expect(q.b).toBeGreaterThanOrEqual(1);
      expect(q.b).toBeLessThanOrEqual(50);
      expect(q.a + q.b).toBeLessThanOrEqual(100);
      expect(q.answer).toBe(q.a + q.b);
    }
  });

  it('subtraction: a in 2-100, b below a, result at least 1', () => {
    for (const q of sampleQuestions('subtraction', 200)) {
      expect(q.a).toBeGreaterThanOrEqual(2);
      expect(q.a).toBeLessThanOrEqual(100);
      expect(q.b).toBeGreaterThanOrEqual(1);
      expect(q.b).toBeLessThan(q.a);
      expect(q.answer).toBe(q.a - q.b);
      expect(q.answer).toBeGreaterThanOrEqual(1);
    }
  });

  it('multiplication: factors in 2-10', () => {
    for (const q of sampleQuestions('multiplication', 200)) {
      expect(q.a).toBeGreaterThanOrEqual(2);
      expect(q.a).toBeLessThanOrEqual(10);
      expect(q.b).toBeGreaterThanOrEqual(2);
      expect(q.b).toBeLessThanOrEqual(10);
      expect(q.answer).toBe(q.a * q.b);
    }
  });

  it('division: exact only, divisor and quotient in 2-10', () => {
    for (const q of sampleQuestions('division', 200)) {
      expect(q.b).toBeGreaterThanOrEqual(2);
      expect(q.b).toBeLessThanOrEqual(10);
      expect(q.a % q.b).toBe(0); // no remainders
      expect(q.answer).toBe(q.a / q.b);
      expect(q.answer).toBeGreaterThanOrEqual(2);
      expect(q.answer).toBeLessThanOrEqual(10);
      expect(q.a).toBeLessThanOrEqual(100);
    }
  });

  it('never produces negative, fractional, or zero answers or options', () => {
    for (const operation of OPERATIONS) {
      for (const q of sampleQuestions(operation, 100)) {
        expect(Number.isInteger(q.answer)).toBe(true);
        expect(q.answer).toBeGreaterThan(0);
        for (const option of q.options) {
          expect(Number.isInteger(option)).toBe(true);
          expect(option).toBeGreaterThan(0);
        }
      }
    }
  });
});

describe('options', () => {
  it('generates 4 unique options within 1-100 with exactly one correct', () => {
    for (const operation of OPERATIONS) {
      for (const q of sampleQuestions(operation, 100)) {
        expectValidQuestion(q);
      }
    }
  });

  it('stays valid at the answer boundaries 1 and 100, where near-misses are sparse', () => {
    // answer = 1 (2 - 1): no candidates below 1 exist.
    expectValidQuestion(buildOptionsProbe('subtraction', 2, 1));
    // answer = 100 (50 + 50): no candidates above 100 exist.
    expectValidQuestion(buildOptionsProbe('addition', 50, 50));
  });

  function buildOptionsProbe(operation: MathOperation, a: number, b: number): MathQuestion {
    const answer = operation === 'addition' ? a + b : a - b;
    return {
      id: `probe:${operation}:${a}:${b}`,
      a,
      b,
      operation,
      answer,
      options: buildOptions(operation, a, b),
    };
  }
});

describe('canonical ids', () => {
  it('sorts operands for commutative operations', () => {
    expect(canonicalId('addition', 7, 3)).toBe('add:3+7');
    expect(canonicalId('addition', 3, 7)).toBe('add:3+7');
    expect(canonicalId('multiplication', 7, 6)).toBe('mul:6x7');
    expect(canonicalId('multiplication', 6, 7)).toBe('mul:6x7');
  });

  it('keeps order for non-commutative operations', () => {
    expect(canonicalId('subtraction', 9, 4)).toBe('sub:9-4');
    expect(canonicalId('division', 56, 8)).toBe('div:56/8');
  });
});

describe('poolSize', () => {
  it('counts unique canonical questions per operation', () => {
    // addition: pairs a<=b, a+b<=100, b<=50 -> 50+49+...+1 = 1275
    expect(poolSize('addition')).toBe(1275);
    // subtraction: a in 2..100 with b in 1..a-1 -> 1+2+...+99 = 4950
    expect(poolSize('subtraction')).toBe(4950);
    // multiplication: unordered factor pairs from 2..10 -> 45
    expect(poolSize('multiplication')).toBe(45);
    // division: divisor x quotient grids within 2..10 -> 9 * 9 = 81
    expect(poolSize('division')).toBe(81);
  });

  it('sums the four pools for a mixed topic', () => {
    expect(deckPoolSize('mixed')).toBe(1275 + 4950 + 45 + 81);
  });

  it('returns 0 for an unknown topic', () => {
    expect(deckPoolSize('nope')).toBe(0);
  });
});

describe('generateQuestion', () => {
  it('skips ids already in the seen set', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const q = generateQuestion('addition', seen)!;
      expect(seen.has(q.id)).toBe(false);
      seen.add(q.id);
    }
    // Every returned id was unique across the run.
    expect(seen.size).toBe(50);
  });

  it('returns null when the pool is fully seen', () => {
    // Exhaust the multiplication pool (45 facts) by id.
    const seen = new Set<string>();
    for (let a = 2; a <= 10; a++) {
      for (let b = 2; b <= 10; b++) {
        seen.add(canonicalId('multiplication', a, b));
      }
    }
    expect(seen.size).toBe(45);
    expect(generateQuestion('multiplication', seen)).toBeNull();
  });
});

describe('generateDeck', () => {
  it('never contains duplicate canonical ids', () => {
    for (const operation of OPERATIONS) {
      const deck = generateDeck(operation, 50);
      const ids = deck.map(q => q.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('caps a multiplication deck at the pool size (45)', () => {
    const deck = generateDeck('multiplication', 50);
    expect(deck.length).toBe(45);
    expect(generateDeck('multiplication', 10).length).toBe(10);
  });

  it('returns the requested size when the pool allows it', () => {
    expect(generateDeck('addition', 10).length).toBe(10);
    expect(generateDeck('subtraction', 25).length).toBe(25);
    expect(generateDeck('division', 50).length).toBe(50);
  });

  it('deals every operation into a mixed deck', () => {
    const deck = generateDeck('mixed', 20);
    const operations = new Set(deck.map(q => q.operation));
    expect(operations.size).toBe(4);
    for (const operation of OPERATIONS) {
      expect(operations.has(operation)).toBe(true);
    }
  });

  it('returns an empty deck for an unknown topic or non-positive size', () => {
    expect(generateDeck('nope', 10)).toEqual([]);
    expect(generateDeck('addition', 0)).toEqual([]);
    expect(generateDeck('addition', -5)).toEqual([]);
  });

  it('keeps every question valid inside a deck', () => {
    for (const question of generateDeck('mixed', 30)) {
      expectValidQuestion(question);
    }
  });
});