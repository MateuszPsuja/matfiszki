import { TestBed } from '@angular/core/testing';
import { QuizService } from './quiz.service';
import type { MathQuestion } from '../models/topic.model';

const question = (id: string, answer: number): MathQuestion => ({
  id,
  a: 1,
  b: 2,
  operation: 'addition',
  answer,
  options: [answer, answer + 1, answer + 2, answer + 3],
});

describe('QuizService completion', () => {
  let service: QuizService;

  beforeEach(() => {
    TestBed.resetTestingModule();
    service = TestBed.inject(QuizService);
  });

  it('marks the quiz complete once the last question is answered correctly', () => {
    service.startQuiz([question('a', 10), question('b', 20)]);

    const first = service.currentQuestion()!;
    expect(service.checkAnswer(first.answer)).toBe(true);
    service.handleCorrectAnswer();
    expect(service.state().isComplete).toBe(false);

    // Answering the final remaining question empties the pool.
    const last = service.currentQuestion()!;
    expect(service.checkAnswer(last.answer)).toBe(true);
    service.handleCorrectAnswer();

    expect(service.state().questions.length).toBe(0);
    expect(service.state().isComplete).toBe(true);
  });

  it('does not keep re-arming the timer after completion', () => {
    service.startQuiz([question('a', 10)]);
    const last = service.currentQuestion()!;
    expect(service.checkAnswer(last.answer)).toBe(true);
    service.handleCorrectAnswer();

    expect(service.state().isComplete).toBe(true);
    // stopTimer() must have cleared the interval handle, otherwise a stale
    // timer keeps ticking (and re-entering the signal) after the quiz ended.
    expect(service.state().timerInterval).toBeNull();
  });
});

describe('QuizService answers', () => {
  let service: QuizService;

  beforeEach(() => {
    TestBed.resetTestingModule();
    service = TestBed.inject(QuizService);
  });

  it('accepts only the option equal to the answer', () => {
    service.startQuiz([question('a', 10)]);
    expect(service.checkAnswer(11)).toBe(false);
    expect(service.checkAnswer(9)).toBe(false);
    expect(service.checkAnswer(10)).toBe(true);
  });

  it('removes the question from the pool on a correct answer', () => {
    service.startQuiz([question('a', 10), question('b', 20), question('c', 30)]);

    const first = service.currentQuestion()!;
    service.checkAnswer(first.answer);
    service.handleCorrectAnswer();

    expect(service.state().questions.map(q => q.id)).not.toContain(first.id);
    expect(service.getCompletedQuestionIds()).toContain(first.id);
  });

  it('re-queues a wrong answer deeper in the pool and counts a first-try miss', () => {
    service.startQuiz([question('a', 10), question('b', 20), question('c', 30), question('d', 40)]);

    const first = service.currentQuestion()!;
    expect(service.checkAnswer(first.answer + 1)).toBe(false);
    service.handleWrongAnswer();

    // The missed question is back in the pool (re-inserted mid-queue, never at
    // the very end for a deck of this size) and the mistake counter moved.
    expect(service.state().questions.map(q => q.id)).toContain(first.id);
    expect(service.state().mistakesCount).toBe(1);
    expect(service.getCompletedQuestionIds()).not.toContain(first.id);
  });
});

describe('QuizService scoring', () => {
  let service: QuizService;

  beforeEach(() => {
    TestBed.resetTestingModule();
    service = TestBed.inject(QuizService);
  });

  /** Answer the currently displayed question correctly and advance. */
  function answerCurrentCorrectly(): void {
    const current = service.currentQuestion()!;
    expect(service.checkAnswer(current.answer)).toBe(true);
    service.handleCorrectAnswer();
  }

  it('scores 100 when every question is answered correctly on the first try', () => {
    service.startQuiz([question('a', 10), question('b', 20), question('c', 30)]);

    while (!service.state().isComplete) answerCurrentCorrectly();

    expect(service.calculateScore()).toBe(100);
  });

  it('scores 75 when one question of four is missed on the first try', () => {
    service.startQuiz([question('a', 10), question('b', 20), question('c', 30), question('d', 40)]);

    // Miss 'a' once (it gets re-queued), then answer everything correctly.
    expect(service.checkAnswer(service.currentQuestion()!.answer + 1)).toBe(false);
    service.handleWrongAnswer();

    while (!service.state().isComplete) answerCurrentCorrectly();

    // 1 distinct first-try miss out of 4 questions -> accuracy (4 - 1) / 4 = 75%.
    expect(service.calculateScore()).toBe(75);
  });

  it('counts a question missed twice as a single failure', () => {
    // Deterministic scenario: a one-question deck, so the re-queued question is
    // always the card shown next (handleWrongAnswer() inserts mid-pool, which
    // with a single remaining question puts it back at index 0).
    service.startQuiz([question('solo', 10)]);

    expect(service.checkAnswer(99)).toBe(false);
    service.handleWrongAnswer();
    expect(service.calculateScore()).toBe(0); // 1 of 1 questions missed

    const solo = service.currentQuestion()!;
    expect(solo.id).toBe('solo'); // re-queued back into the pool
    expect(service.checkAnswer(99)).toBe(false);
    service.handleWrongAnswer();
    // Second miss of the SAME question must not change the score.
    expect(service.calculateScore()).toBe(0);

    while (!service.state().isComplete) answerCurrentCorrectly();
    expect(service.calculateScore()).toBe(0);
  });

  it('returns 0 for an empty deck without producing NaN', () => {
    service.startQuiz([]);
    expect(Number.isNaN(service.calculateScore())).toBe(false);
    expect(service.calculateScore()).toBe(0);
  });

  it('clears first-try misses when a new quiz starts', () => {
    service.startQuiz([question('a', 10), question('b', 20)]);
    expect(service.checkAnswer(service.currentQuestion()!.answer + 1)).toBe(false);
    service.handleWrongAnswer();
    expect(service.calculateScore()).toBe(50);

    // A fresh run must not inherit the previous run's misses.
    service.startQuiz([question('c', 30), question('d', 40)]);
    while (!service.state().isComplete) answerCurrentCorrectly();
    expect(service.calculateScore()).toBe(100);
  });
});