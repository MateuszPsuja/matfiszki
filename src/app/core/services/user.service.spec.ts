import { TestBed } from '@angular/core/testing';
import { UserService } from './user.service';
import { StorageService } from './storage.service';
import type { UserProfile, UserStats } from '../models/user.model';
import { defaultAvatarTraits } from '../data/avatar-traits';
import type { AvatarConfig } from 'angular-avatar-player';

const avatar = (id: string, name: string): AvatarConfig => ({
  id,
  name,
  ...defaultAvatarTraits(),
});

/**
 * In-memory stand-in for StorageService. UserService is unit-tested against this
 * so the merge/leaderboard logic is exercised in isolation; StorageService's own
 * persistence behaviour is covered by storage.service.spec.ts.
 */
class FakeStorage {
  readonly store = new Map<string, unknown>();

  getItem<T>(key: string, defaultValue: T): T {
    return this.store.has(key) ? (this.store.get(key) as T) : defaultValue;
  }

  setItem<T>(key: string, value: T): void {
    this.store.set(key, value);
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }
}

describe('UserService.saveQuizResult', () => {
  let service: UserService;
  let storage: FakeStorage;
  let user: UserProfile;

  beforeEach(() => {
    TestBed.resetTestingModule();
    storage = new FakeStorage();
    TestBed.configureTestingModule({
      providers: [{ provide: StorageService, useValue: storage }],
    });
    service = TestBed.inject(UserService);
    user = service.createUser('Ada', avatar('a1', 'Ada'));
  });

  it('records the first result', () => {
    service.saveQuizResult(user.id, 's1', 80, 2, '01:23', ['a', 'b']);

    const stats = service.getUserStats(user.id);
    expect(stats.subjectScores['s1']).toEqual({
      subjectId: 's1',
      completedQuestions: ['a', 'b'],
      bestScore: 80,
      totalAttempts: 1,
    });
    expect(stats.history.length).toBe(1);
    expect(stats.history[0].score).toBe(80);
  });

  it('unions completedQuestions and keeps the best score across attempts', () => {
    service.saveQuizResult(user.id, 's1', 60, 3, '02:00', ['a', 'b']);
    service.saveQuizResult(user.id, 's1', 90, 1, '01:00', ['b', 'c']);

    const score = service.getUserStats(user.id).subjectScores['s1'];
    expect([...score.completedQuestions].sort()).toEqual(['a', 'b', 'c']);
    expect(score.bestScore).toBe(90);
    expect(score.totalAttempts).toBe(2);
  });

  it('does not lower the best score on a worse attempt', () => {
    service.saveQuizResult(user.id, 's1', 90, 0, '01:00', ['a']);
    service.saveQuizResult(user.id, 's1', 40, 5, '03:00', ['a']);

    expect(service.getUserStats(user.id).subjectScores['s1'].bestScore).toBe(90);
  });

  it('keeps at most 20 history entries, newest first', () => {
    for (let i = 0; i < 25; i++) {
      service.saveQuizResult(user.id, 's1', i, 0, '00:10', [`w${i}`]);
    }

    const history = service.getUserStats(user.id).history;
    expect(history.length).toBe(20);
    // The most recent save takes the top slot; the oldest kept is the 6th save.
    expect(history[0].score).toBe(24);
    expect(history[19].score).toBe(5);
  });

  it('writes the merged stats to storage', () => {
    service.saveQuizResult(user.id, 's1', 70, 1, '01:00', ['a']);

    const stored = storage.store.get('user-stats') as Record<string, UserStats> | undefined;
    expect(stored?.[user.id].subjectScores['s1'].bestScore).toBe(70);
  });

  it('resetStats clears every user\'s results', () => {
    service.saveQuizResult(user.id, 's1', 70, 1, '01:00', ['a']);
    service.resetStats();

    expect(service.getUserStats(user.id).history.length).toBe(0);
    expect(storage.store.has('user-stats')).toBe(false);
  });
});

describe('UserService.getLeaderboard', () => {
  let service: UserService;
  let storage: FakeStorage;

  beforeEach(() => {
    TestBed.resetTestingModule();
    storage = new FakeStorage();
    TestBed.configureTestingModule({
      providers: [{ provide: StorageService, useValue: storage }],
    });
    service = TestBed.inject(UserService);
  });

  it('sorts by best score, then by total quizzes', () => {
    const u1 = service.createUser('One', avatar('a1', 'One'));
    const u2 = service.createUser('Two', avatar('a2', 'Two'));
    const u3 = service.createUser('Three', avatar('a3', 'Three'));

    // u3: best 90 over 2 quizzes, u2: best 90 over 1, u1: best 60 over 3.
    service.saveQuizResult(u2.id, 's1', 90, 0, '01:00', ['a']);
    service.saveQuizResult(u3.id, 's1', 80, 0, '01:00', ['a']);
    service.saveQuizResult(u3.id, 's2', 90, 0, '01:00', ['a']);
    service.saveQuizResult(u1.id, 's1', 60, 0, '01:00', ['a']);
    service.saveQuizResult(u1.id, 's2', 50, 0, '01:00', ['a']);
    service.saveQuizResult(u1.id, 's3', 40, 0, '01:00', ['a']);

    const board = service.getLeaderboard();
    expect(board.map(e => e.user.id)).toEqual([u3.id, u2.id, u1.id]);
    expect(board[0].bestScore).toBe(90);
    expect(board[0].totalQuizzes).toBe(2);
  });

  it('counts quizzes from totalAttempts, not the capped history', () => {
    const u = service.createUser('One', avatar('a1', 'One'));
    for (let i = 0; i < 25; i++) {
      service.saveQuizResult(u.id, 's1', 50, 0, '00:10', [`w${i}`]);
    }

    const entry = service.getLeaderboard().find(e => e.user.id === u.id);
    expect(entry?.totalQuizzes).toBe(25);
  });

  it('includes users without stats with zero', () => {
    const u1 = service.createUser('One', avatar('a1', 'One'));
    const u2 = service.createUser('Two', avatar('a2', 'Two'));
    service.saveQuizResult(u1.id, 's1', 70, 0, '01:00', ['a']);

    const board = service.getLeaderboard();
    const u2entry = board.find(e => e.user.id === u2.id);
    expect(u2entry?.bestScore).toBe(0);
    expect(u2entry?.totalQuizzes).toBe(0);
  });
});

describe('UserService.deleteUser', () => {
  let service: UserService;
  let storage: FakeStorage;
  let user: UserProfile;

  beforeEach(() => {
    TestBed.resetTestingModule();
    storage = new FakeStorage();
    TestBed.configureTestingModule({
      providers: [{ provide: StorageService, useValue: storage }],
    });
    service = TestBed.inject(UserService);
    user = service.createUser('Ada', avatar('a1', 'Ada'));
  });

  it('removes the profile from users() and from storage', () => {
    service.deleteUser(user.id);

    expect(service.users().find(u => u.id === user.id)).toBeUndefined();
    const stored = storage.store.get('users') as UserProfile[] | undefined;
    expect(stored?.find(u => u.id === user.id)).toBeUndefined();
  });

  it('removes the user\'s stats from allStats() and from storage, keeping others intact', () => {
    const other = service.createUser('Bo', avatar('a2', 'Bo'));
    service.saveQuizResult(user.id, 's1', 80, 0, '01:00', ['a']);
    service.saveQuizResult(other.id, 's1', 60, 0, '01:00', ['a']);

    service.deleteUser(user.id);

    expect(service.allStats()[user.id]).toBeUndefined();
    const stored = storage.store.get('user-stats') as Record<string, UserStats> | undefined;
    expect(stored?.[user.id]).toBeUndefined();
    expect(stored?.[other.id]?.subjectScores['s1'].bestScore).toBe(60);
  });

  it('clears activeUser() and the stored active id when deleting the active user', () => {
    expect(service.activeUser()?.id).toBe(user.id);

    service.deleteUser(user.id);

    expect(service.activeUser()).toBeNull();
    expect(storage.store.get('active-user')).toBeNull();
  });

  it('leaves activeUser() untouched when deleting a non-active user', () => {
    const other = service.createUser('Bo', avatar('a2', 'Bo'));
    service.setActiveUser(other);

    service.deleteUser(user.id);

    expect(service.activeUser()?.id).toBe(other.id);
  });

  it('removes the deleted user from getLeaderboard()', () => {
    const other = service.createUser('Bo', avatar('a2', 'Bo'));
    service.saveQuizResult(user.id, 's1', 90, 0, '01:00', ['a']);
    service.saveQuizResult(other.id, 's1', 60, 0, '01:00', ['a']);

    service.deleteUser(user.id);

    expect(service.getLeaderboard().find(e => e.user.id === user.id)).toBeUndefined();
  });
});