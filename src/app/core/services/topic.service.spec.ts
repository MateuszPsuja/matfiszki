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
    // Every normal pool exceeds 50, so the first three rows fill up.
    expect(service.getDeckOptions('addition')).toEqual([
      { size: 'small', count: 10 },
      { size: 'medium', count: 25 },
      { size: 'large', count: 50 },
      // Super easy is capped by the easy pool (25 addition facts) at 10.
      { size: 'super', count: 10 },
    ]);

    // Multiplication has only 45 unique facts: "Dużo" shows 45, not 50.
    // Its easy pool holds just 5 facts (product at most 10).
    expect(service.getDeckOptions('multiplication')).toEqual([
      { size: 'small', count: 10 },
      { size: 'medium', count: 25 },
      { size: 'large', count: 45 },
      { size: 'super', count: 5 },
    ]);

    // Division's easy pool holds 8 facts (dividend at most 10).
    expect(service.getDeckOptions('division')).toEqual([
      { size: 'small', count: 10 },
      { size: 'medium', count: 25 },
      { size: 'large', count: 50 },
      { size: 'super', count: 8 },
    ]);

    // Mixed sums the four pools (6351 normal, 83 easy), so every row fills up.
    expect(service.getDeckOptions('mixed').every(o => o.count > 0)).toBe(true);
    expect(service.getDeckOptions('mixed').map(o => o.count)).toEqual([10, 25, 50, 10]);
  });

  it('returns zero counts for an unknown topic', () => {
    expect(service.getDeckOptions('nope').every(o => o.count === 0)).toBe(true);
  });
});