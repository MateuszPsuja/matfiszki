import { Injectable, signal } from '@angular/core';
import type { AvatarConfig } from 'angular-avatar-player';
import type { UserProfile, UserStats, QuizHistoryEntry, SubjectScore } from '../models/user.model';
import { StorageService } from './storage.service';

@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly USERS_KEY = 'users';
  private readonly STATS_KEY = 'user-stats';
  private readonly ACTIVE_USER_KEY = 'active-user';

  readonly users = signal<UserProfile[]>([]);
  readonly activeUser = signal<UserProfile | null>(null);
  readonly allStats = signal<Record<string, UserStats>>({});

  constructor(private storage: StorageService) {
    this.loadUsers();
    this.loadActiveUser();
    this.loadStats();
  }

  private loadUsers(): void {
    const users = this.storage.getItem<UserProfile[]>(this.USERS_KEY, []);
    this.users.set(users);
  }

  /**
   * Restores quiz statistics from localStorage. Without this the `allStats`
   * signal stayed empty on every page load, so the leaderboard always showed
   * zero scores even though results were being saved under STATS_KEY.
   */
  private loadStats(): void {
    const stats = this.storage.getItem<Record<string, UserStats>>(this.STATS_KEY, {});
    this.allStats.set(stats);
  }

  private loadActiveUser(): void {
    const activeId = this.storage.getItem<string | null>(this.ACTIVE_USER_KEY, null);
    if (activeId) {
      const user = this.users().find(u => u.id === activeId) ?? null;
      this.activeUser.set(user);
    }
  }

  private saveUsers(): void {
    this.storage.setItem(this.USERS_KEY, this.users());
  }

  createUser(name: string, avatarConfig: AvatarConfig): UserProfile {
    const user: UserProfile = {
      id: crypto.randomUUID(),
      name,
      avatarConfig,
      createdAt: new Date().toISOString(),
    };
    this.users.update(users => [...users, user]);
    this.saveUsers();
    this.setActiveUser(user);
    return user;
  }

  updateUser(id: string, updates: Partial<UserProfile>): void {
    this.users.update(users =>
      users.map(u => u.id === id ? { ...u, ...updates } : u)
    );
    this.saveUsers();
    if (this.activeUser()?.id === id) {
      const updated = this.users().find(u => u.id === id);
      if (updated) this.activeUser.set(updated);
    }
  }

  deleteUser(id: string): void {
    this.users.update(users => users.filter(u => u.id !== id));
    this.saveUsers();
    if (this.activeUser()?.id === id) {
      this.setActiveUser(null);
    }

    // Purge the deleted user's stats too. `setItem` (not `removeItem`) so
    // other users' records survive; an empty `{}` is harmless.
    const all = { ...this.allStats() };
    delete all[id];
    this.allStats.set(all);
    this.storage.setItem(this.STATS_KEY, all);
  }

  setActiveUser(user: UserProfile | null): void {
    this.activeUser.set(user);
    this.storage.setItem(this.ACTIVE_USER_KEY, user?.id ?? null);
  }

  getUserStats(userId: string): UserStats {
    const all = this.allStats();
    return all[userId] ?? {
      userId,
      subjectScores: {},
      history: [],
    };
  }

  saveQuizResult(
    userId: string,
    subjectId: string,
    score: number,
    mistakes: number,
    time: string,
    completedQuestions: string[],
  ): void {
    const all = { ...this.allStats() };
    const stats = all[userId] ?? { userId, subjectScores: {}, history: [] };

    // Update subject score
    const existingScore = stats.subjectScores[subjectId];
    const newScore: SubjectScore = {
      subjectId,
      completedQuestions: [
        ...new Set([...(existingScore?.completedQuestions ?? []), ...completedQuestions]),
      ],
      bestScore: Math.max(existingScore?.bestScore ?? 0, score),
      totalAttempts: (existingScore?.totalAttempts ?? 0) + 1,
    };

    // Add to history (keep last 20)
    const entry: QuizHistoryEntry = {
      date: new Date().toLocaleDateString('pl-PL') + ' ' +
            new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }),
      score,
      mistakes,
      time,
      subjectId,
    };

    all[userId] = {
      ...stats,
      subjectScores: { ...stats.subjectScores, [subjectId]: newScore },
      history: [entry, ...stats.history].slice(0, 20),
    };

    this.allStats.set(all);
    this.storage.setItem(this.STATS_KEY, all);
  }

  /**
   * Wipe every saved quiz result (scores, attempts and history) for ALL users,
   * keeping the profiles themselves intact. Used by the leaderboard's reset
   * button so inflated legacy scores can be cleared without touching localStorage
   * by hand. The in-memory `allStats` signal is cleared too, so the board updates
   * immediately instead of waiting for a reload.
   */
  resetStats(): void {
    this.allStats.set({});
    this.storage.removeItem(this.STATS_KEY);
  }

  getLeaderboard(): Array<{ user: UserProfile; bestScore: number; totalQuizzes: number }> {
    const all = this.allStats();
    return this.users()
      .map(user => {
        const stats = all[user.id];
        if (!stats) return { user, bestScore: 0, totalQuizzes: 0 };

        const scores = Object.values(stats.subjectScores);
        const bestScore = scores.length > 0 ? Math.max(...scores.map(s => s.bestScore)) : 0;
        // Sum of attempts per subject: `history` is capped at the last 20 entries,
        // so using its length would undercount quizzes played.
        const totalQuizzes = scores.reduce((sum, s) => sum + (s.totalAttempts ?? 0), 0);

        return { user, bestScore, totalQuizzes };
      })
      .sort((a, b) => b.bestScore - a.bestScore || b.totalQuizzes - a.totalQuizzes);
  }
}