import { TestBed } from '@angular/core/testing';
import { TopicService } from './topic.service';

describe('TopicService', () => {
  let service: TopicService;

  beforeEach(() => {
    TestBed.resetTestingModule();
    service = TestBed.inject(TopicService);
  });

  it('exposes the five math topics', () => {
    const topics = service.getTopics();
    expect(topics.map(t => t.id)).toEqual([
      'addition',
      'subtraction',
      'multiplication',
      'division',
      'mixed',
    ]);
    expect(topics.every(t => t.namePl.length > 0 && t.icon.length > 0)).toBe(true);
  });

  it('finds a topic by id and returns undefined for unknown ids', () => {
    expect(service.getTopicById('addition')?.operation).toBe('addition');
    expect(service.getTopicById('mixed')?.operation).toBe('mixed');
    expect(service.getTopicById('nope')).toBeUndefined();
  });

  it('caps deck options by the topic pool', () => {
    // Every pool except multiplication exceeds 50, so all three rows fill up.
    expect(service.getDeckOptions('addition')).toEqual([
      { size: 'small', count: 10 },
      { size: 'medium', count: 25 },
      { size: 'large', count: 50 },
    ]);

    // Multiplication has only 45 unique facts: "Dużo" shows 45, not 50.
    expect(service.getDeckOptions('multiplication')).toEqual([
      { size: 'small', count: 10 },
      { size: 'medium', count: 25 },
      { size: 'large', count: 45 },
    ]);

    // Mixed sums the four pools (6351), so every row fills up.
    expect(service.getDeckOptions('mixed').every(o => o.count > 0)).toBe(true);
    expect(service.getDeckOptions('mixed').map(o => o.count)).toEqual([10, 25, 50]);
  });

  it('returns zero counts for an unknown topic', () => {
    expect(service.getDeckOptions('nope').every(o => o.count === 0)).toBe(true);
  });
});