import { Injectable, signal } from '@angular/core';
import type { MathQuestion } from '../models/topic.model';

export interface QuizState {
  questions: MathQuestion[];
  currentIndex: number;
  mistakesCount: number;
  startTime: number | null;
  timerInterval: ReturnType<typeof setInterval> | null;
  isComplete: boolean;
}

@Injectable({ providedIn: 'root' })
export class QuizService {
  private readonly _state = signal<QuizState>({
    questions: [],
    currentIndex: 0,
    mistakesCount: 0,
    startTime: null,
    timerInterval: null,
    isComplete: false,
  });

  /** Size of the deck when the quiz started - needed for scoring, since `questions` shrinks as you answer. */
  private totalQuestions = 0;

  /** Ids of questions answered correctly at least once during this run. */
  private readonly masteredIds = new Set<string>();

  /**
   * Ids of questions that were missed on their FIRST attempt, deduplicated: a
   * question failed twice still counts as one failure. This is what the score
   * is built from - see calculateScore().
   */
  private readonly wrongFirstTryIds = new Set<string>();

  readonly state = this._state.asReadonly();
  readonly currentQuestion = signal<MathQuestion | null>(null);
  readonly progress = signal({ completed: 0, total: 0, mistakes: 0 });
  readonly elapsedTime = signal('00:00');

  startQuiz(questions: MathQuestion[]): void {
    const shuffled = this.shuffleArray([...questions]);
    this.totalQuestions = shuffled.length;
    this.masteredIds.clear();
    this.wrongFirstTryIds.clear();

    this._state.set({
      questions: shuffled,
      currentIndex: 0,
      mistakesCount: 0,
      startTime: Date.now(),
      timerInterval: null,
      isComplete: false,
    });

    this.updateCurrentQuestion();
    this.startTimer();
  }

  private updateCurrentQuestion(): void {
    const state = this._state();
    const question = state.questions[state.currentIndex] ?? null;
    this.currentQuestion.set(question);

    // Progress is measured against the ORIGINAL deck size: `completed` counts the
    // questions mastered so far, while `total` stays fixed. Deriving it from the
    // shrinking pool always produced completed === 0 and a frozen bar.
    this.progress.set({
      completed: this.masteredIds.size,
      total: this.totalQuestions,
      mistakes: state.mistakesCount,
    });
  }

  private startTimer(): void {
    this.stopTimer();
    const interval = setInterval(() => {
      const state = this._state();
      if (state.startTime) {
        const elapsed = Math.floor((Date.now() - state.startTime) / 1000);
        const minutes = Math.floor(elapsed / 60).toString().padStart(2, '0');
        const seconds = (elapsed % 60).toString().padStart(2, '0');
        this.elapsedTime.set(`${minutes}:${seconds}`);
      }
    }, 1000);

    this._state.update(s => ({ ...s, timerInterval: interval }));
  }

  stopTimer(): void {
    const state = this._state();
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      this._state.update(s => ({ ...s, timerInterval: null }));
    }
  }

  getElapsedTime(): string {
    return this.elapsedTime();
  }

  /** True when the picked option equals the current question's answer. */
  checkAnswer(selected: number): boolean {
    const question = this.currentQuestion();
    if (!question) return false;
    return selected === question.answer;
  }

  handleCorrectAnswer(): void {
    const state = this._state();
    // Remember the question as mastered before it leaves the pool.
    const answered = state.questions[state.currentIndex];
    if (answered) this.masteredIds.add(answered.id);

    // Remove question from pool (it's been mastered)
    const newQuestions = [...state.questions];
    newQuestions.splice(state.currentIndex, 1);

    this._state.update(s => ({ ...s, questions: newQuestions }));
    // Refresh progress right away - advanceToNext() may find an empty pool and
    // return before calling updateCurrentQuestion(), which would leave the bar stale.
    this.refreshProgress();
    this.advanceToNext();
  }

  handleWrongAnswer(): void {
    const state = this._state();
    const question = state.questions[state.currentIndex];

    // Record the miss for scoring - but only once per question, so a question
    // that is re-queued and failed again does not double-count against the score.
    if (question) this.wrongFirstTryIds.add(question.id);

    // Move question deeper in queue (not to the very end)
    const newQuestions = [...state.questions];
    newQuestions.splice(state.currentIndex, 1);
    const insertPos = Math.min(
      newQuestions.length,
      Math.max(3, Math.floor(newQuestions.length / 2))
    );
    newQuestions.splice(insertPos, 0, question);

    this._state.update(s => ({
      ...s,
      questions: newQuestions,
      mistakesCount: s.mistakesCount + 1,
    }));

    this.refreshProgress();
    this.advanceToNext();
  }

  /** Re-publish the progress snapshot from current state (mastered count / deck size). */
  private refreshProgress(): void {
    const state = this._state();
    this.progress.set({
      completed: this.masteredIds.size,
      total: this.totalQuestions,
      mistakes: state.mistakesCount,
    });
  }

  private advanceToNext(): void {
    const state = this._state();
    if (state.questions.length === 0) {
      this._state.update(s => ({ ...s, isComplete: true }));
      this.stopTimer();
      return;
    }

    // Always show index 0 since we removed/inserted questions
    this._state.update(s => ({ ...s, currentIndex: 0 }));
    this.updateCurrentQuestion();
  }

  calculateScore(): number {
    // Accuracy-based score: the share of deck questions answered correctly on
    // their FIRST try. Deduplicating misses per question means re-answering a
    // previously-missed question neither inflates nor deflates the result -
    // only distinct first-try failures count.
    if (this.totalQuestions === 0) return 0;
    const accuracy = 1 - this.wrongFirstTryIds.size / this.totalQuestions;
    return Math.max(0, Math.min(100, Math.round(accuracy * 100)));
  }

  getCompletedQuestionIds(): string[] {
    // Questions answered correctly at least once during this run.
    return [...this.masteredIds];
  }

  private shuffleArray<T>(array: T[]): T[] {
    const newArray = [...array];
    for (let i = newArray.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [newArray[i], newArray[j]] = [newArray[j], newArray[i]];
    }
    return newArray;
  }

  reset(): void {
    this.stopTimer();
    this.totalQuestions = 0;
    this.masteredIds.clear();
    this.wrongFirstTryIds.clear();
    this._state.set({
      questions: [],
      currentIndex: 0,
      mistakesCount: 0,
      startTime: null,
      timerInterval: null,
      isComplete: false,
    });
    this.currentQuestion.set(null);
    this.progress.set({ completed: 0, total: 0, mistakes: 0 });
    this.elapsedTime.set('00:00');
  }
}