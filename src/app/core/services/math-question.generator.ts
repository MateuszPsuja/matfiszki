import type { MathOperation, MathQuestion, TopicOperation } from '../models/topic.model';

/** Every answer and option stays inside this inclusive range. */
const MIN_VALUE = 1;
const MAX_VALUE = 100;

/**
 * Resample budget when hunting for a question not yet seen. Bounded so a fully
 * exhausted pool (e.g. all 45 multiplication facts) terminates instead of
 * spinning forever.
 */
const MAX_QUESTION_ATTEMPTS = 300;

const OPERATIONS: MathOperation[] = ['addition', 'subtraction', 'multiplication', 'division'];

/** poolSize() results, computed once per operation and cached. */
const poolCache = new Map<MathOperation, number>();

function randomInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Canonical question key. Commutative operations (+, x) use sorted operands so
 * `3+7` and `7+3` collapse into one question and can never appear twice in a
 * deck. Division keeps its natural order: for `a / b`, a is the dividend.
 */
export function canonicalId(operation: MathOperation, a: number, b: number): string {
  switch (operation) {
    case 'addition':
      return `add:${Math.min(a, b)}+${Math.max(a, b)}`;
    case 'subtraction':
      return `sub:${a}-${b}`;
    case 'multiplication':
      return `mul:${Math.min(a, b)}x${Math.max(a, b)}`;
    case 'division':
      return `div:${a}/${b}`;
  }
}

function computeAnswer(operation: MathOperation, a: number, b: number): number {
  switch (operation) {
    case 'addition':
      return a + b;
    case 'subtraction':
      return a - b;
    case 'multiplication':
      return a * b;
    case 'division':
      return a / b;
  }
}

/**
 * Sample operands per the range table:
 * - `+`: a, b in 1-50 with the sum at most 100.
 * - `-`: a in 2-100, b below a, so the result is at least 1.
 * - `x`: a, b in 2-10 (product at most 100).
 * - `÷`: exact only - divisor and quotient both in 2-10, dividend = their
 *   product (at most 100).
 */
function sampleOperands(operation: MathOperation): { a: number; b: number } {
  switch (operation) {
    case 'addition': {
      const a = randomInt(1, 50);
      const b = randomInt(1, Math.min(50, 100 - a));
      return { a, b };
    }
    case 'subtraction': {
      const a = randomInt(2, 100);
      const b = randomInt(1, a - 1);
      return { a, b };
    }
    case 'multiplication':
      return { a: randomInt(2, 10), b: randomInt(2, 10) };
    case 'division': {
      const divisor = randomInt(2, 10);
      const quotient = randomInt(2, 10);
      return { a: divisor * quotient, b: divisor };
    }
  }
}

/**
 * Near-miss candidates, best first: operation-specific slips (swapped-operand
 * result for `-`, off-by-one factor for `x`/`÷`), then the generic correct±1,
 * ±2, ±10 band. Invalid values (outside 1-100 or equal to the answer) are
 * filtered by the caller.
 */
function distractorCandidates(operation: MathOperation, a: number, b: number, answer: number): number[] {
  const specific: number[] = [];
  switch (operation) {
    case 'addition':
      // Commutative: swapping the operands yields the same answer, so there is
      // no operation-specific slip to offer.
      break;
    case 'subtraction':
      // The classic mistake: adding instead of subtracting.
      specific.push(a + b);
      break;
    case 'multiplication':
      // Off-by-one factor: a*(b±1) = answer±a and a*(b±1) = answer±b.
      specific.push(answer - a, answer + a, answer - b, answer + b);
      break;
    case 'division':
      // Doubling the quotient, or confusing the divisor with the answer.
      specific.push(answer * 2, b);
      break;
  }

  const general = [answer - 10, answer - 2, answer - 1, answer + 1, answer + 2, answer + 10];
  return [...specific, ...general];
}

/**
 * Build the frozen 4-option set for one question: the answer plus three unique
 * distractors, all within 1-100, shuffled so the correct answer never sits in
 * a fixed position. Near-miss candidates come first; when they run out (sparse
 * around the 1 and 100 boundaries) random values in 1-100 fill the remaining
 * slots, with a deterministic sweep as the final guarantee of termination.
 */
export function buildOptions(operation: MathOperation, a: number, b: number): number[] {
  const answer = computeAnswer(operation, a, b);
  const options: number[] = [answer];
  const used = new Set<number>([answer]);

  for (const candidate of distractorCandidates(operation, a, b, answer)) {
    if (options.length >= 4) break;
    if (candidate >= MIN_VALUE && candidate <= MAX_VALUE && !used.has(candidate)) {
      used.add(candidate);
      options.push(candidate);
    }
  }

  // Random fallback: at most 4 values are taken, so 96 of the 100 candidates
  // remain valid and sampling terminates with probability 1.
  let guard = 0;
  while (options.length < 4 && guard < 1000) {
    guard++;
    const candidate = randomInt(MIN_VALUE, MAX_VALUE);
    if (!used.has(candidate)) {
      used.add(candidate);
      options.push(candidate);
    }
  }

  // Deterministic backstop - unreachable in practice, but it makes the
  // "always exactly 4 options" invariant unconditional.
  for (let value = MIN_VALUE; value <= MAX_VALUE && options.length < 4; value++) {
    if (!used.has(value)) {
      used.add(value);
      options.push(value);
    }
  }

  return shuffle(options);
}

/**
 * Sample one question whose canonical id is not in `seen`. Returns null when
 * the pool is exhausted (every question already seen) within the attempt
 * budget. Pure: no Angular, no localStorage, no side effects beyond Math.random.
 */
export function generateQuestion(operation: MathOperation, seen: Set<string>): MathQuestion | null {
  for (let attempt = 0; attempt < MAX_QUESTION_ATTEMPTS; attempt++) {
    const { a, b } = sampleOperands(operation);
    const id = canonicalId(operation, a, b);
    if (seen.has(id)) continue;

    const answer = computeAnswer(operation, a, b);
    return {
      id,
      a,
      b,
      operation,
      answer,
      options: Object.freeze(buildOptions(operation, a, b)),
    };
  }
  return null;
}

/**
 * Number of unique canonical questions an operation can produce, computed by
 * enumerating the operand ranges once and caching the result.
 */
export function poolSize(operation: MathOperation): number {
  const cached = poolCache.get(operation);
  if (cached !== undefined) return cached;

  const ids = new Set<string>();
  switch (operation) {
    case 'addition':
      for (let a = 1; a <= 50; a++) {
        for (let b = 1; b <= Math.min(50, 100 - a); b++) {
          ids.add(canonicalId('addition', a, b));
        }
      }
      break;
    case 'subtraction':
      for (let a = 2; a <= 100; a++) {
        for (let b = 1; b < a; b++) {
          ids.add(canonicalId('subtraction', a, b));
        }
      }
      break;
    case 'multiplication':
      for (let a = 2; a <= 10; a++) {
        for (let b = 2; b <= 10; b++) {
          ids.add(canonicalId('multiplication', a, b));
        }
      }
      break;
    case 'division':
      for (let divisor = 2; divisor <= 10; divisor++) {
        for (let quotient = 2; quotient <= 10; quotient++) {
          ids.add(canonicalId('division', divisor * quotient, divisor));
        }
      }
      break;
  }

  poolCache.set(operation, ids.size);
  return ids.size;
}

/**
 * Topic ids double as operation names ('addition' ... 'division', plus
 * 'mixed'), so this resolves either a topic id or a bare operation into the
 * list of operations to deal from. Unknown ids yield no operations.
 */
export function operationsForTopic(topicId: TopicOperation | string): MathOperation[] {
  if (topicId === 'mixed') return [...OPERATIONS];
  return (OPERATIONS as string[]).includes(topicId) ? [topicId as MathOperation] : [];
}

/** Total unique-question pool for a topic ('mixed' sums the four operations). */
export function deckPoolSize(topicId: TopicOperation | string): number {
  return operationsForTopic(topicId).reduce((sum, operation) => sum + poolSize(operation), 0);
}

/**
 * Sample `size` unique questions for a topic, or as many as the pool allows.
 * A single-operation topic samples until the deck is full or the pool is
 * exhausted; 'mixed' deals round-robin (operation order shuffled each round)
 * so every operation appears early in the deck.
 */
export function generateDeck(topicId: TopicOperation | string, size: number): MathQuestion[] {
  const deck: MathQuestion[] = [];
  if (size <= 0) return deck;

  const operations = operationsForTopic(topicId);
  if (operations.length === 0) return deck;

  const seen = new Set<string>();

  if (operations.length === 1) {
    const operation = operations[0];
    while (deck.length < size) {
      const question = generateQuestion(operation, seen);
      if (!question) break; // Pool exhausted.
      seen.add(question.id);
      deck.push(question);
    }
    return deck;
  }

  const exhausted = new Set<MathOperation>();
  while (deck.length < size && exhausted.size < operations.length) {
    const order = shuffle(operations.filter(operation => !exhausted.has(operation)));
    for (const operation of order) {
      if (deck.length >= size) break;
      const question = generateQuestion(operation, seen);
      if (!question) {
        exhausted.add(operation);
        continue;
      }
      seen.add(question.id);
      deck.push(question);
    }
  }
  return deck;
}