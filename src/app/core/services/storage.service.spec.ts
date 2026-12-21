import { TestBed } from '@angular/core/testing';
import { StorageService } from './storage.service';

/**
 * Node 25 exposes an experimental `localStorage` global that is a non-functional
 * stub (every method is `undefined`) unless `--localstorage-file` points at a
 * valid path, and it shadows jsdom's implementation in the test environment.
 * Swap in a working in-memory Storage so StorageService can be exercised.
 *
 * The API methods are defined non-enumerably so `Object.keys(localStorage)`
 * yields only the stored item keys - exactly what a real Storage does, and what
 * `clearAll()` relies on.
 */
function installMemoryStorage(): void {
  const data: Record<string, string> = {};
  const hide = (name: string, value: unknown) =>
    Object.defineProperty(data, name, { value, enumerable: false, writable: true, configurable: true });

  hide('getItem', (key: string) =>
    Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null,
  );
  hide('setItem', (key: string, value: string) => {
    data[key] = String(value);
  });
  hide('removeItem', (key: string) => {
    delete data[key];
  });
  hide('clear', () => {
    for (const key of Object.keys(data)) delete data[key];
  });
  hide('key', (index: number) => Object.keys(data)[index] ?? null);
  Object.defineProperty(data, 'length', {
    get: () => Object.keys(data).length,
    enumerable: false,
    configurable: true,
  });

  Object.defineProperty(globalThis, 'localStorage', {
    value: data,
    configurable: true,
    writable: true,
  });
}

describe('StorageService', () => {
  let service: StorageService;

  beforeEach(() => {
    TestBed.resetTestingModule();
    installMemoryStorage();
    service = TestBed.inject(StorageService);
  });

  it('namespaces keys with the app prefix', () => {
    service.setItem('users', [{ id: 'u1' }]);
    expect(localStorage.getItem('fiszki-mat-users')).toBe(JSON.stringify([{ id: 'u1' }]));
    // The bare key must not be written - the prefix is what keeps the app's
    // data separate from anything else on the origin.
    expect(localStorage.getItem('users')).toBeNull();
  });

  it('returns the default when the key is missing', () => {
    expect(service.getItem('missing', 42)).toBe(42);
  });

  it('round-trips values through JSON', () => {
    service.setItem('score', { best: 90 });
    expect(service.getItem('score', null)).toEqual({ best: 90 });
  });

  it('falls back to the default when stored JSON is corrupt', () => {
    localStorage.setItem('fiszki-mat-corrupt', '{not json');
    expect(service.getItem('corrupt', [])).toEqual([]);
  });

  it('removeItem deletes the namespaced key', () => {
    service.setItem('users', []);
    service.removeItem('users');
    expect(localStorage.getItem('fiszki-mat-users')).toBeNull();
  });

  it('clearAll removes only app keys', () => {
    localStorage.setItem('other-app-key', 'x');
    service.setItem('users', []);
    service.clearAll();
    expect(localStorage.getItem('fiszki-mat-users')).toBeNull();
    expect(localStorage.getItem('other-app-key')).toBe('x');
  });
});