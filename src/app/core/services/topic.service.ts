import { Injectable } from '@angular/core';
import type { MathTopic } from '../models/topic.model';
import { deckPoolSize } from './math-question.generator';

/** How many questions a session should cover - chosen on the "how much?" screen. */
export type DeckSize = 'small' | 'medium' | 'large' | 'super';

/** Questions per deck size; the actual count is capped by the topic's pool. */
export const DECK_SIZES: Record<DeckSize, number> = {
  small: 10,
  medium: 25,
  large: 50,
  super: 10,
};

/**
 * The five math topics. Static data - no dynamic import, no illustration
 * helpers - so the quiz can build a deck synchronously on first render.
 */
const TOPICS: MathTopic[] = [
  {
    id: 'addition',
    namePl: 'Dodawanie',
    nameEn: 'Addition',
    icon: '➕',
    color: 'from-emerald-500 to-teal-500',
    difficulty: 'beginner',
    operation: 'addition',
  },
  {
    id: 'subtraction',
    namePl: 'Odejmowanie',
    nameEn: 'Subtraction',
    icon: '➖',
    color: 'from-sky-500 to-blue-500',
    difficulty: 'beginner',
    operation: 'subtraction',
  },
  {
    id: 'multiplication',
    namePl: 'Mnożenie',
    nameEn: 'Multiplication',
    icon: '✖️',
    color: 'from-violet-500 to-purple-500',
    difficulty: 'intermediate',
    operation: 'multiplication',
  },
  {
    id: 'division',
    namePl: 'Dzielenie',
    nameEn: 'Division',
    icon: '➗',
    color: 'from-amber-500 to-orange-500',
    difficulty: 'intermediate',
    operation: 'division',
  },
  {
    id: 'mixed',
    namePl: 'Wszystkie razem',
    nameEn: 'Mixed',
    icon: '🎲',
    color: 'from-pink-500 to-rose-500',
    difficulty: 'advanced',
    operation: 'mixed',
  },
];

@Injectable({ providedIn: 'root' })
export class TopicService {
  getTopics(): MathTopic[] {
    return TOPICS;
  }

  getTopicById(id: string): MathTopic | undefined {
    return TOPICS.find(topic => topic.id === id);
  }

  /**
   * How many questions each deck size would yield for a topic. Every option is
   * capped by the topic's unique-question pool - multiplication has only 45
   * facts, so its "Dużo" row shows 45, not 50. "Super" is capped by the easy
   * pool instead (every number at most 10), which is smaller: multiplication
   * shows 5, division 8.
   */
  getDeckOptions(topicId: string): Array<{ size: DeckSize; count: number }> {
    const pool = deckPoolSize(topicId);
    const superPool = deckPoolSize(topicId, true);
    return (Object.keys(DECK_SIZES) as DeckSize[]).map(size => ({
      size,
      count:
        size === 'super'
          ? Math.min(DECK_SIZES.super, superPool)
          : Math.min(DECK_SIZES[size], pool),
    }));
  }
}