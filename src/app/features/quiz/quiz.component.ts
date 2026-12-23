import { Component, signal, inject, computed, effect, OnInit, OnDestroy } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { QuizService } from '../../core/services/quiz.service';
import { TopicService, DECK_SIZES } from '../../core/services/topic.service';
import type { DeckSize } from '../../core/services/topic.service';
import { generateDeck } from '../../core/services/math-question.generator';
import { SoundService } from '../../core/services/sound.service';
import { UserService } from '../../core/services/user.service';
import { SvgAvatarComponent } from 'angular-avatar-player';
import type { MathOperation, MathQuestion } from '../../core/models/topic.model';

/** How long the answer feedback stays on screen before advancing to the next question. */
const FEEDBACK_DELAY_MS = 2000;

/** Display symbol for each operation, used by the question card. */
const OPERATION_SYMBOLS: Record<MathOperation, string> = {
  addition: '+',
  subtraction: '−',
  multiplication: '×',
  division: '÷',
};

@Component({
  selector: 'app-quiz',
  imports: [SvgAvatarComponent],
  template: `
    <div class="min-h-screen p-4">
      <div class="max-w-2xl mx-auto">
        <header class="flex items-center gap-3 sm:gap-6 py-6 sm:py-8 mb-4 sm:mb-6">
          <!-- Left column: Back button -->
          <div class="shrink-0">
            <button (click)="goBack()" class="btn-chunky btn-chunky-white text-sm sm:text-base px-3 sm:px-4">Wróć</button>
          </div>

          <!-- Middle column: two columns of their own - the player's avatar on the LEFT,
               then the topic name stacked next to it. The flex-1/min-w-0 pair
               lets the title truncate instead of pushing the timer off screen; items-center
               keeps both halves vertically aligned with each other. -->
          <div class="flex flex-row items-center justify-center gap-3 sm:gap-5 flex-1 min-w-0">
            <!-- The player's own avatar. The idsPrefix binding is required whenever more than one
                 avatar is inlined: clip-path ids resolve document-wide, so a shared prefix
                 would make every avatar clip against the first one on the page. -->
            @if (player(); as p) {
              <div class="w-16 h-16 sm:w-20 sm:h-20 shrink-0 bg-sunshine/15 rounded-full flex items-center justify-center overflow-hidden ring-4 ring-ink shadow-[3px_3px_0_rgba(43,43,58,0.25)]">
                <app-svg-avatar [config]="p.avatarConfig" [idsPrefix]="'quiz-' + p.id" />
              </div>
            }
            <div class="flex flex-col items-start justify-center gap-0.5 sm:gap-1 min-w-0">
              @if (currentTopic(); as topic) {
                <h1 class="title-fun text-ink text-xl sm:text-3xl truncate leading-tight">
                  {{ topic.icon }} {{ topic.namePl }}
                </h1>
              }
              <span class="text-xs sm:text-base text-ink/70 font-bold">
                {{ currentTopic()?.nameEn }}
              </span>
            </div>
          </div>

          <!-- Right column: Timer. tabular-nums gives every digit the same advance
               width and min-w reserves room for "MM:SS", so ticking numbers never
               resize the chip or shove the rest of the header around. -->
          <div class="flex justify-end shrink-0">
            <div class="chip bg-sunshine text-ink text-sm sm:text-base min-w-[5ch] text-center tabular-nums">{{ elapsedTime() }}</div>
          </div>
        </header>
        <div class="mb-6">
          <div class="progress-track">
            <div class="progress-fill" [style.width.%]="progressPercent()"></div>
          </div>
          <p class="text-center text-sm font-bold text-ink/70 mt-1">{{ progress().completed }} / {{ progress().total }}</p>
        </div>
        @if (currentQuestion(); as question) {
          <div class="sticker sticker-static p-6 sm:p-8">
            <div class="text-center mb-8">
              <h2 class="title-fun text-5xl sm:text-6xl text-ink">
                {{ question.a }} {{ symbol(question.operation) }} {{ question.b }} <span class="text-ink/40">=</span> ?
              </h2>
            </div>
            <div class="grid grid-cols-2 gap-3 sm:gap-4">
              @for (option of question.options; track $index) {
                <button (click)="pickAnswer(option)" [disabled]="isChecking()"
                        class="btn-chunky text-2xl sm:text-3xl py-5"
                        [class.bg-mint]="optionClasses(option) === 'bg-mint'"
                        [class.bg-coral]="optionClasses(option) === 'bg-coral'"
                        [class.opacity-40]="optionClasses(option) === 'opacity-40'">
                  {{ option }}
                </button>
              }
            </div>
            @if (feedback()) {
              <div class="sticker sticker-static animate-bounce-in p-4 text-center font-bold text-ink mt-4" [class.bg-mint/40]="feedback() === 'correct'" [class.bg-coral/30]="feedback() === 'incorrect'">
                @if (feedback() === 'correct') { Świetnie! } @else { Prawidłowa odpowiedź: <strong>{{ correctAnswer() }}</strong> }
              </div>
            }
          </div>
        } @else {
          <div class="sticker sticker-static p-12 text-center">
            <div class="animate-spin w-12 h-12 border-4 border-grape border-t-transparent rounded-full mx-auto mb-4"></div>
            <p class="font-bold text-ink/70">Ładowanie...</p>
          </div>
        }
      </div>
    </div>
  `,
})
export default class QuizComponent implements OnInit, OnDestroy {
  private quizService = inject(QuizService);
  private topicService = inject(TopicService);
  private soundService = inject(SoundService);
  private userService = inject(UserService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly currentQuestion = signal<MathQuestion | null>(null);
  readonly progress = signal({ completed: 0, total: 0, mistakes: 0 });
  readonly elapsedTime = signal('00:00');
  readonly feedback = signal<'correct' | 'incorrect' | null>(null);
  readonly isChecking = signal(false);

  /** The option the player just picked - drives the green/red highlight. */
  readonly picked = signal<number | null>(null);

  /** The right answer, revealed in the feedback banner after a wrong pick. */
  readonly correctAnswer = signal<number | null>(null);

  private readonly userId = signal('');
  private readonly topicId = signal('');

  /**
   * Deck size picked on the previous screen. Anything unrecognised (or absent)
   * falls back to 'large'.
   */
  private readonly deckSize = signal<DeckSize>('large');

  /** Current topic being quizzed - used to show its name in the header. */
  readonly currentTopic = computed(() => this.topicService.getTopicById(this.topicId()) ?? null);

  /**
   * The profile behind this quiz, which supplies the avatar shown in the header.
   * Null for an unknown `userId`, which makes the template skip the badge rather
   * than render an empty circle.
   */
  readonly player = computed(() => this.userService.users().find(u => u.id === this.userId()) ?? null);

  /** Set once the deck has actually started, so we don't restart it twice. */
  private quizStarted = false;

  /**
   * Latches the end-of-quiz transition so `finishQuiz()` can only ever run once.
   *
   * `isComplete` stays true for the rest of the session (nothing clears it until
   * the next beginQuiz/reset), and syncFromService() is called from a mirroring
   * effect plus a 1s timer - so without this latch every subsequent signal change
   * re-entered finishQuiz(), which saved the result and navigated again in a tight
   * synchronous loop. That pegged the main thread at 100% CPU: the page froze and
   * nothing could be clicked. See quiz.component.spec.ts for the regression guard.
   */
  private finished = false;

  /**
   * Pending timers for the answer-feedback sequence (advance to next question).
   * Tracked so ngOnDestroy() can cancel them - otherwise a queued callback would
   * poke the service after this component is gone.
   */
  private pendingTimers: number[] = [];

  /**
   * Set in ngOnDestroy(). Async continuations (queued timers) can still resolve
   * after the component is gone; every path that touches the service or
   * navigates checks this flag first.
   */
  private destroyed = false;

  constructor() {
    // Mirror the service's live state into the component signals. Without this,
    // progress and elapsedTime were only copied once at quiz start (and after
    // each answer), so the progress bar and clock appeared frozen.
    //
    // NOTE: this effect must not write a signal it also reads. syncFromService()
    // already copies `progress`, so writing it here too made Angular treat the
    // effect as self-invalidating and drop the update - which is what froze the
    // bar at 0/N after every answer.
    effect(() => {
      const question = this.quizService.currentQuestion();
      if (!question) return; // No active quiz (before start / after reset): nothing to mirror.

      // While feedback is showing, keep the answered question on screen - swapping
      // it now would flicker the card mid-feedback. resetForNextQuestion() syncs after.
      if (this.isChecking()) return;
      this.syncFromService();
    });
  }

  ngOnInit(): void {
    this.userId.set(this.route.snapshot.paramMap.get('userId') ?? '');
    this.topicId.set(this.route.snapshot.paramMap.get('subjectId') ?? '');

    // Honour the deck size chosen on /deck/:userId/:subjectId. A bad or missing
    // value simply leaves the 'large' default in place.
    const size = this.route.snapshot.queryParamMap.get('size');
    if (size === 'small' || size === 'medium' || size === 'large' || size === 'super') {
      this.deckSize.set(size);
    }

    this.beginQuiz();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.quizService.stopTimer();
    this.soundService.dispose();
    this.clearPendingTimers();
  }

  /** Cancel every queued feedback timer (called on teardown and before a new answer). */
  private clearPendingTimers(): void {
    this.pendingTimers.forEach(id => clearTimeout(id));
    this.pendingTimers = [];
  }

  /**
   * setTimeout that is cancelled automatically when the component is destroyed.
   * Also a no-op once destroyed.
   */
  private later(callback: () => void, delayMs: number): void {
    if (this.destroyed) return;

    const id = window.setTimeout(() => {
      this.pendingTimers = this.pendingTimers.filter(t => t !== id);
      callback();
    }, delayMs);
    this.pendingTimers.push(id);
  }

  private beginQuiz(): void {
    // Defensive latch: beginQuiz() must never re-arm a running deck.
    if (this.quizStarted) return;

    // The deck is generated synchronously from the pure question generator and
    // capped by the topic's pool (e.g. multiplication yields 45, not 50).
    // Super easy mode samples the easy ranges instead (every number at most 10).
    const deck = generateDeck(
      this.topicId(),
      DECK_SIZES[this.deckSize()],
      this.deckSize() === 'super',
    );
    if (deck.length === 0) return;

    this.quizStarted = true;
    // Clear the end-of-quiz latch: a fresh deck is a fresh run that must be able
    // to finish again (replaying the same topic would otherwise never navigate).
    this.finished = false;
    this.quizService.startQuiz(deck);
    this.syncFromService();
  }

  /**
   * Pull the current question/progress/timer out of the service into component
   * signals. Bails out once destroyed: a late timer must not poke a torn-down
   * component (which could otherwise save + navigate from nowhere).
   */
  private syncFromService(): void {
    if (this.destroyed) return;

    const question = this.quizService.currentQuestion();
    this.currentQuestion.set(question);
    this.progress.set(this.quizService.progress());
    this.elapsedTime.set(this.quizService.getElapsedTime());

    if (this.quizService.state().isComplete) this.finishQuiz();
  }

  /** Display symbol (+, −, ×, ÷) for the question card. */
  symbol(operation: MathOperation): string {
    return OPERATION_SYMBOLS[operation];
  }

  /**
   * Highlight classes for one answer button while feedback is showing: the
   * correct answer turns green (always, and on a correct pick), a wrong pick
   * turns red, and everything else dims. Empty string while no pick happened.
   */
  optionClasses(option: number): string {
    if (!this.isChecking()) return '';
    const question = this.currentQuestion();
    if (!question) return '';
    if (option === question.answer) return 'bg-mint';
    if (option === this.picked()) return 'bg-coral';
    return 'opacity-40';
  }

  pickAnswer(option: number): void {
    if (this.isChecking()) return;
    const question = this.currentQuestion();
    if (!question) return;

    // Drop any sequence left over from a previous question before starting a new one.
    this.clearPendingTimers();

    this.isChecking.set(true);
    this.picked.set(option);

    const isCorrect = this.quizService.checkAnswer(option);
    if (isCorrect) {
      this.feedback.set('correct');
      void this.soundService.playCorrect();
    } else {
      this.feedback.set('incorrect');
      this.correctAnswer.set(question.answer);
      void this.soundService.playWrong();
    }

    // Advance once the feedback beat has played. Options stay attached to the
    // question object, so a re-queued question reappears with the same options.
    this.later(() => {
      if (isCorrect) {
        this.quizService.handleCorrectAnswer();
      } else {
        this.quizService.handleWrongAnswer();
      }
      this.resetForNextQuestion();
    }, FEEDBACK_DELAY_MS);
  }

  private resetForNextQuestion(): void {
    this.feedback.set(null);
    this.picked.set(null);
    this.correctAnswer.set(null);
    this.isChecking.set(false);
    // Re-read the service immediately instead of waiting for a mirroring tick.
    // Routed through later() so the callback is cancelled if we are destroyed
    // inside this window - a raw setTimeout would otherwise still run.
    this.later(() => {
      this.syncFromService();
    }, 0);
  }

  private finishQuiz(): void {
    // Latch: isComplete stays true until the next beginQuiz()/reset(), so every
    // later syncFromService() call would otherwise re-run this whole block -
    // saving the result and navigating again, forever. That synchronous loop is
    // what froze the page at the end of a quiz.
    if (this.finished) return;
    this.finished = true;

    // A late continuation must not save or navigate from a destroyed component.
    if (this.destroyed) return;

    this.quizService.stopTimer();
    const score = this.quizService.calculateScore();
    const time = this.quizService.getElapsedTime();
    const completedQuestions = this.quizService.getCompletedQuestionIds();

    this.userService.saveQuizResult(
      this.userId(),
      this.topicId(),
      score,
      this.quizService.state().mistakesCount,
      time,
      completedQuestions,
    );
    this.router.navigate(['/summary', this.userId(), this.topicId()], {
      state: { score, time, mistakes: this.quizService.state().mistakesCount },
    });
  }

  goBack(): void {
    this.quizService.reset();
    this.router.navigate(['/subjects', this.userId()]);
  }

  progressPercent(): number {
    const p = this.progress();
    if (p.total === 0) return 0;
    return Math.max(5, (p.completed / p.total) * 100);
  }
}