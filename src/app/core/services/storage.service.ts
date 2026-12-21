import { Injectable } from '@angular/core';

const STORAGE_PREFIX = 'fiszki-mat-';

@Injectable({ providedIn: 'root' })
export class StorageService {
  private getKey(key: string): string {
    return `${STORAGE_PREFIX}${key}`;
  }

  getItem<T>(key: string, defaultValue: T): T {
    try {
      const raw = localStorage.getItem(this.getKey(key));
      return raw ? JSON.parse(raw) : defaultValue;
    } catch {
      return defaultValue;
    }
  }

  setItem<T>(key: string, value: T): void {
    try {
      localStorage.setItem(this.getKey(key), JSON.stringify(value));
    } catch (e) {
      console.warn(`StorageService: failed to save ${key}`, e);
    }
  }

  removeItem(key: string): void {
    localStorage.removeItem(this.getKey(key));
  }

  clearAll(): void {
    const keys = Object.keys(localStorage).filter(k => k.startsWith(STORAGE_PREFIX));
    keys.forEach(k => localStorage.removeItem(k));
  }
}