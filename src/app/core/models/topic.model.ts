export type SubjectDifficulty = 'beginner' | 'intermediate' | 'advanced';

/** The four arithmetic operations a single question can ask about. */
export type MathOperation = 'addition' | 'subtraction' | 'multiplication' | 'division';

/** A topic deals with one operation, or with all of them when 'mixed'. */
export type TopicOperation = MathOperation | 'mixed';

export interface MathTopic {
  id: string;
  namePl: string;
  nameEn: string;
  icon: string; // emoji
  color: string; // Tailwind gradient classes
  difficulty: SubjectDifficulty;
  operation: TopicOperation;
}

/**
 * One quiz question: `a <operation> b = ?` with the answer and a frozen set of
 * four options generated once when the question enters the deck.
 *
 * `id` is a canonical key ("add:7+3"); commutative operations use sorted
 * operands so `3+7` and `7+3` are the same question and can never appear
 * twice in one deck.
 */
export interface MathQuestion {
  id: string;
  a: number;
  b: number;
  operation: MathOperation;
  answer: number;
  /** Frozen 4-option set, generated once when the question enters the deck. */
  options: readonly number[];
}