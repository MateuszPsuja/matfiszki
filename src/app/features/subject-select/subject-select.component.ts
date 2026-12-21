import { Component, signal, inject } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { TopicService } from '../../core/services/topic.service';
import type { MathTopic } from '../../core/models/topic.model';

@Component({
  selector: 'app-subject-select',
  imports: [],
  template: `
    <div class="min-h-screen p-4">
      <div class="max-w-4xl mx-auto">
        <!-- Header -->
        <header class="text-center py-8">
          <h1 class="title-fun text-3xl sm:text-4xl text-tangerine rotate-[-1deg] mb-2">
            <span class="icon-wiggle">🎯</span> Wybierz temat nauki
          </h1>
          <p class="text-lg text-ink/70">Co dziś chcesz potrenować?</p>
        </header>

        <!-- Topic Grid -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
          @for (topic of topics(); track topic.id) {
            <button
              (click)="selectTopic(topic)"
              class="sticker p-5 text-left"
            >
              <div class="flex items-center gap-4">
                <!-- Icon tile keeps the topic's own gradient; the ink outline and
                     hard shadow give it the sticker look. -->
                <div class="w-16 h-16 shrink-0 rounded-2xl bg-gradient-to-br {{ topic.color }} border-[3px] border-ink shadow-[3px_3px_0_rgba(43,43,58,0.25)] flex items-center justify-center text-3xl">
                  <span class="icon-wiggle">{{ topic.icon }}</span>
                </div>
                <div class="min-w-0">
                  <h3 class="title-fun text-xl text-ink">{{ topic.namePl }}</h3>
                  <p class="text-sm text-ink/60">{{ topic.nameEn }}</p>
                  <div class="flex flex-wrap items-center gap-2 mt-2">
                    <span class="chip"
                          [class.bg-mint/40]="topic.difficulty === 'beginner'"
                          [class.bg-sunshine/50]="topic.difficulty === 'intermediate'"
                          [class.bg-coral/30]="topic.difficulty === 'advanced'">
                      @if (topic.difficulty === 'beginner') { 🌱 } @else if (topic.difficulty === 'intermediate') { ⭐ } @else { 🔥 }
                      {{ getDifficultyLabel(topic.difficulty) }}
                    </span>
                    <span class="chip bg-paper">{{ getChipLabel(topic) }}</span>
                  </div>
                </div>
              </div>
            </button>
          }
        </div>

        <!-- Back Button -->
        <div class="text-center mt-8">
          <button
            (click)="goBack()"
            class="btn-chunky btn-chunky-ghost text-sm"
          >
            ← Wróć do wyboru profilu
          </button>
        </div>
      </div>
    </div>
  `,
})
export default class SubjectSelectComponent {
  private topicService = inject(TopicService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly topics = signal<MathTopic[]>([]);

  constructor() {
    // Topics are static, but keep the signal shape so the grid stays reactive.
    this.topics.set(this.topicService.getTopics());
  }

  selectTopic(topic: MathTopic): void {
    const userId = this.route.snapshot.paramMap.get('userId');
    if (!userId) return;

    // Every topic's pool exceeds 10, so the deck-size step always comes first.
    this.router.navigate(['/deck', userId, topic.id]);
  }

  goBack(): void {
    this.router.navigate(['/users']);
  }

  /** Second chip: what the topic deals with, e.g. "Liczby do 100". */
  getChipLabel(topic: MathTopic): string {
    return {
      addition: 'Sumy do 100',
      subtraction: 'Różnice do 100',
      multiplication: 'Tabelka mnożenia',
      division: 'Dzielenie do 100',
      mixed: 'Wszystkie działania',
    }[topic.id] ?? topic.nameEn;
  }

  getDifficultyLabel(difficulty: string): string {
    const labels: Record<string, string> = {
      beginner: 'Łatwy',
      intermediate: 'Średni',
      advanced: 'Trudny',
    };
    return labels[difficulty] ?? difficulty;
  }
}