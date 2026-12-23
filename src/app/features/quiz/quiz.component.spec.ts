import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { vi } from 'vitest';
import QuizComponent from './quiz.component';
import { QuizService } from '../../core/services/quiz.service';
import { SoundService } from '../../core/services/sound.service';
import { UserService } from '../../core/services/user.service';
import type { MathQuestion } from '../../core/models/topic.model';

/**
 * Component-side guards for the quiz lifecycle.
 *
 * These mount the real `QuizComponent` (with stubbed audio/route services and
 * the real topic + question generator) instead of re-implementing its logic,
 * so a regression in the component - most importantly the `finished` latch
 * that stops `finishQuiz()` from re-running - is actually caught here.
 *
 * Fake timers keep the feedback beat (and the 10-question deck loop)
 * instant; `advanceTimersByTimeAsync` also flushes the microtasks Angular
 * uses to run effects between timer callbacks.
 */
describe('QuizComponent', () => {
  const navigate = vi.fn();
  const saveQuizResult = vi.fn();

  let fixture: ComponentFixture<QuizComponent>;
  let component: QuizComponent;
  let quizService: QuizService;

  /** Mount the component honouring the given `?size=` query param (null = absent). */
  function mount(size: string | null): void {
    navigate.mockClear();
    saveQuizResult.mockClear();
    vi.useFakeTimers();
    TestBed.resetTestingModule();

    TestBed.configureTestingModule({
      imports: [QuizComponent],
      providers: [
        { provide: Router, useValue: { navigate } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: { get: (key: string) => (key === 'userId' ? 'u1' : 'addition') },
              queryParamMap: { get: (key: string) => (key === 'size' ? size : null) },
            },
          },
        },
        // jsdom implements no AudioContext, so the audio service is stubbed
        // to settle immediately.
        {
          provide: SoundService,
          useValue: {
            playCorrect: () => Promise.resolve(),
            playWrong: () => Promise.resolve(),
            dispose: () => {},
          },
        },
        { provide: UserService, useValue: { users: signal([]), saveQuizResult } },
      ],
    });

    fixture = TestBed.createComponent(QuizComponent);
    component = fixture.componentInstance;
    quizService = TestBed.inject(QuizService);
    fixture.detectChanges(); // runs ngOnInit -> beginQuiz
  }

  beforeEach(() => mount('small'));

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
  });

  /** Fire the pending feedback timers, then render. */
  async function flush(ms: number): Promise<void> {
    await vi.advanceTimersByTimeAsync(ms);
    fixture.detectChanges();
  }

  /** Answer the currently displayed question correctly through the real UI path. */
  async function answerCurrentCorrectly(): Promise<void> {
    const question = component.currentQuestion()!;
    component.pickAnswer(question.answer);
    await flush(2100);
  }

  function answerButtons(): HTMLButtonElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('.grid button'));
  }

  it('auto-starts the deck on init', () => {
    expect(quizService.state().questions.length).toBe(10);
    expect(component.currentQuestion()).toBeTruthy();
  });

  it('renders the question and four answer buttons', () => {
    const question = component.currentQuestion()!;
    const el = fixture.nativeElement as HTMLElement;

    const h2 = el.querySelector('h2')!;
    expect(h2.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      `${question.a} ${component.symbol(question.operation)} ${question.b} = ?`,
    );

    const buttons = answerButtons();
    expect(buttons.length).toBe(4);
    const shown = buttons.map(b => Number(b.textContent?.trim()));
    expect(shown.sort((x, y) => x - y)).toEqual([...question.options].sort((x, y) => x - y));
  });

  it('disables the buttons and highlights the pick during feedback', () => {
    const question = component.currentQuestion()!;
    const wrong = question.options.find(o => o !== question.answer)!;

    component.pickAnswer(wrong);
    fixture.detectChanges();

    expect(component.isChecking()).toBe(true);
    expect(answerButtons().every(b => b.disabled)).toBe(true);
    expect(component.optionClasses(question.answer)).toBe('bg-mint');
    expect(component.optionClasses(wrong)).toBe('bg-coral');
    expect(component.correctAnswer()).toBe(question.answer);

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Prawidłowa odpowiedź');
  });

  it('advances after a correct pick without counting a mistake', async () => {
    const question = component.currentQuestion()!;
    await answerCurrentCorrectly();

    expect(quizService.state().mistakesCount).toBe(0);
    expect(quizService.state().questions.length).toBe(9);
    expect(quizService.getCompletedQuestionIds()).toContain(question.id);
  });

  it('re-queues a missed question and scores it as a first-try miss', async () => {
    const question = component.currentQuestion()!;
    const wrong = question.options.find(o => o !== question.answer)!;

    component.pickAnswer(wrong);
    await flush(2100);

    // The question is back in the pool and the mistake counter moved, but the
    // next card is a different one (re-inserted mid-queue, not at the front).
    expect(quizService.state().questions.map(q => q.id)).toContain(question.id);
    expect(quizService.state().mistakesCount).toBe(1);
    expect(component.currentQuestion()!.id).not.toBe(question.id);

    // Finish the deck: 1 distinct first-try miss out of 10 questions -> 90%.
    while (!quizService.state().isComplete) await answerCurrentCorrectly();

    expect(saveQuizResult).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(
      ['/summary', 'u1', 'addition'],
      expect.objectContaining({ state: expect.objectContaining({ score: 90 }) }),
    );
  });

  it('finishes exactly once - saves and navigates a single time', async () => {
    while (!quizService.state().isComplete) await answerCurrentCorrectly();

    expect(saveQuizResult).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(
      ['/summary', 'u1', 'addition'],
      expect.objectContaining({ state: expect.objectContaining({ score: 100 }) }),
    );
  });

  it('does not re-finish when service signals change after completion', async () => {
    while (!quizService.state().isComplete) await answerCurrentCorrectly();
    expect(navigate).toHaveBeenCalledTimes(1);

    // The elapsed-time tick is what used to re-enter finishQuiz() in a tight
    // loop (save + navigate forever) and freeze the page. The latch must hold.
    quizService.elapsedTime.set('00:05');
    fixture.detectChanges();
    await flush(0);

    expect(navigate).toHaveBeenCalledTimes(1);
    expect(saveQuizResult).toHaveBeenCalledTimes(1);
  });

  it('stops the timer and cancels pending feedback on destroy', async () => {
    const question = component.currentQuestion()!;
    component.pickAnswer(question.answer);

    fixture.destroy();
    vi.useRealTimers(); // the pending feedback callback must never run against a torn-down service

    expect(quizService.state().timerInterval).toBeNull();
    expect(quizService.state().questions.length).toBe(10); // handleCorrectAnswer never ran
  });

  describe('size=super', () => {
    beforeEach(() => mount('super'));

    it('starts an easy deck of at most 10 questions with answers at most 10', () => {
      const questions = quizService.state().questions;
      expect(questions.length).toBeGreaterThan(0);
      expect(questions.length).toBeLessThanOrEqual(10);
      for (const q of questions) {
        expect(q.a).toBeLessThanOrEqual(10);
        expect(q.b).toBeLessThanOrEqual(10);
        expect(q.answer).toBeLessThanOrEqual(10);
      }
      expect(component.currentQuestion()).toBeTruthy();
    });

    it('finishes the super easy deck and saves the result', async () => {
      while (!quizService.state().isComplete) await answerCurrentCorrectly();

      expect(saveQuizResult).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith(
        ['/summary', 'u1', 'addition'],
        expect.objectContaining({ state: expect.objectContaining({ score: 100 }) }),
      );
    });
  });
});