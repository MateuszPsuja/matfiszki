import type { AvatarConfig } from 'angular-avatar-player';

export interface UserProfile {
  id: string;
  name: string;
  avatarConfig: AvatarConfig;
  createdAt: string; // ISO date
}

export interface UserStats {
  userId: string;
  subjectScores: Record<string, SubjectScore>;
  history: QuizHistoryEntry[];
}

export interface SubjectScore {
  subjectId: string;
  completedQuestions: string[];
  bestScore: number;
  totalAttempts: number;
}

export interface QuizHistoryEntry {
  date: string;
  score: number;
  mistakes: number;
  time: string;
  subjectId: string;
}