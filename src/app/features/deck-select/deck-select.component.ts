import { Component, signal, inject, computed } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { TopicService } from '../../core/services/topic.service';
import type { DeckSize } from '../../core/services/topic.service';
import { deckPoolSize } from '../../core/services/math-question.generator';

/**
 * Asks how many questions the session should cover before starting the quiz.
 *
 * Every topic's normal pool exceeds 10, so this step always runs; the option
 * counts are capped by the topic's unique-question pool (multiplication shows
 * 45). "Super Łatwo" is capped by the easy pool instead - every number in the
 * question stays at most 10 - which is smaller (multiplication shows 5).
 */
@Component({
  selector: 'app-deck-select',
  imports: [],
  template: `
    <div class="min-h-screen p-4">
      <div class="max-w-md mx-auto">
        <header class="text-center py-8">
          @if (topic(); as t) {
            <div class="w-20 h-20 mx-auto rounded-2xl bg-gradient-to-br {{ t.color }} border-[3px] border-ink shadow-[4px_4px_0_rgba(43,43,58,0.25)] flex items-center justify-center text-4xl mb-3 rotate-[-2deg]">
              <span class="icon-wiggle">{{ t.icon }}</span>
            </div>
          }
          <h1 class="title-fun text-2xl sm:text-3xl text-ink">
            Ile pytań chcesz potrenować?
          </h1>
          <p class="text-ink/70 mt-1">{{ topic()?.namePl }} · {{ totalQuestions() }} pytań dostępnych</p>
        </header>

        <div class="space-y-4">
          @for (option of options(); track option.size) {
            <button
              (click)="start(option.size)"
              [disabled]="option.count === 0"
              class="sticker w-full p-5 text-left flex items-center justify-between gap-4 disabled:opacity-50 disabled:hover:translate-y-0"
            >
              <div class="min-w-0">
                <div class="title-fun text-xl text-ink">{{ getLabel(option.size) }}</div>
                <div class="text-sm text-ink/60">{{ getDescription(option) }}</div>
              </div>
              <!-- Big count in an accent circle: green / yellow / red kept from the old design,
                   grape for the super easy deck. -->
              <div class="w-14 h-14 shrink-0 rounded-full border-[3px] border-ink flex items-center justify-center title-fun text-2xl shadow-[2px_2px_0_rgba(43,43,58,0.25)]"
                   [class.bg-mint]="option.size === 'small'"
                   [class.bg-sunshine]="option.size === 'medium'"
                   [class.bg-coral]="option.size === 'large'"
                   [class.bg-grape]="option.size === 'super'"
                   [class.text-white]="option.size !== 'medium'">
                {{ option.count }}
              </div>
            </button>
          }
        </div>

        <div class="text-center mt-8">
          <button (click)="goBack()" class="btn-chunky btn-chunky-ghost text-sm">← Wróć</button>
        </div>
      </div>
    </div>
  `,
})
export default class DeckSelectComponent {
  private topicService = inject(TopicService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly options = signal<Array<{ size: DeckSize; count: number }>>([]);

  private readonly topicId = () => this.route.snapshot.paramMap.get('subjectId') ?? '';

  readonly topic = signal(this.topicService.getTopicById(this.topicId()) ?? null);

  readonly totalQuestions = computed(() => deckPoolSize(this.topicId()));

  constructor() {
    this.options.set(this.topicService.getDeckOptions(this.topicId()));
  }

  start(size: DeckSize): void {
    const userId = this.route.snapshot.paramMap.get('userId');
    if (!userId) return;
    // Size travels in the URL so a refresh or a shared link keeps the same deck.
    this.router.navigate(['/quiz', userId, this.topicId()], { queryParams: { size } });
  }

  goBack(): void {
    const userId = this.route.snapshot.paramMap.get('userId');
    if (userId) this.router.navigate(['/subjects', userId]);
    else this.router.navigate(['/users']);
  }

  getLabel(size: DeckSize): string {
    return { small: 'Mało', medium: 'Średnio', large: 'Dużo', super: 'Super Łatwo' }[size];
  }

  getDescription(option: { size: DeckSize; count: number }): string {
    if (option.size === 'super') {
      return 'Liczb i wyników do 10';
    }
    if (option.size === 'large') {
      // "Dużo" means the whole pool; name it when the pool is smaller than 50.
      return option.count < 50 ? `Wszystkie dostępne (${option.count})` : 'Wszystkie dostępne pytania';
    }
    return `${option.count} pytań`;
  }
}