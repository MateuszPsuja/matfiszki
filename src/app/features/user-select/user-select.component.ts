import { Component, signal, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SvgAvatarComponent } from 'angular-avatar-player';
import type { AvatarConfig } from 'angular-avatar-player';
import { UserService } from '../../core/services/user.service';
import type { UserProfile } from '../../core/models/user.model';
import { defaultAvatarTraits } from '../../core/data/avatar-traits';
import AvatarEditorComponent from '../../shared/avatar-editor.component';

@Component({
  selector: 'app-user-select',
  imports: [RouterLink, SvgAvatarComponent, AvatarEditorComponent],
  template: `
    <div class="min-h-screen p-4">
      <div class="max-w-4xl mx-auto">
        <!-- Header -->
        <header class="text-center py-8">
          <h1 class="title-fun text-4xl sm:text-5xl text-grape rotate-[-2deg] mb-2">
            <span class="icon-wiggle">📚</span> matFiszki
          </h1>
          <p class="text-lg text-ink/70">Wybierz swój profil lub stwórz nowy!</p>
        </header>

        <!-- User List -->
        @if (users().length > 0 && !showCreateForm()) {
          <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 mb-8">
            @for (user of users(); track user.id) {
              <!-- A div, not a button: the edit/delete icons below are themselves buttons and
                   buttons cannot nest. The avatar area stays clickable to select. -->
              <div class="relative sticker p-4">
                @if (confirmDeleteId() === user.id) {
                  <div class="absolute inset-0 rounded-[1.25rem] bg-paper/95 flex flex-col items-center justify-center gap-3 p-4 z-10">
                    <p class="text-sm font-bold text-ink text-center">Usunąć profil {{ user.name }}?</p>
                    <div class="flex flex-col gap-2 w-full">
                      <button
                        type="button"
                        (click)="deleteUser(user.id)"
                        class="btn-chunky btn-coral w-full text-sm px-3 py-2"
                      >
                        Tak, usuń
                      </button>
                      <button
                        type="button"
                        (click)="confirmDeleteId.set(null)"
                        class="btn-chunky btn-chunky-ghost w-full text-sm px-3 py-2"
                      >
                        Anuluj
                      </button>
                    </div>
                  </div>
                }
                <!-- Delete profile: top-left, mirrors the edit button top-right. -->
                <button
                  type="button"
                  (click)="confirmDeleteId.set(user.id)"
                  [attr.aria-label]="'Usuń profil ' + user.name"
                  title="Usuń profil"
                  class="btn-chunky btn-chunky-white absolute top-2 left-2 w-12 h-12 p-1 rounded-full text-lg"
                >
                  🗑️
                </button>
                <!-- Edit profile: opens /profile/:userId, which owns the name and avatar editor. -->
                <button
                  type="button"
                  (click)="editUser(user)"
                  [attr.aria-label]="'Edytuj profil ' + user.name"
                  title="Edytuj profil"
                  class="btn-chunky btn-chunky-white absolute top-2 right-2 w-12 h-12 p-1 rounded-full text-lg"
                >
                  ✏️
                </button>

                <button (click)="selectUser(user)" class="w-full mt-8">
                  <div class="w-20 h-20 mx-auto mb-3 bg-grape/15 border-[3px] border-ink ring-4 ring-grape/40 rounded-full flex items-center justify-center overflow-hidden">
                    <!-- Unique prefix per profile: clip-path ids are resolved document-wide, so a shared one would make every avatar clip against the first. -->
                    <app-svg-avatar [config]="user.avatarConfig" [idsPrefix]="'u-' + user.id" />
                  </div>
                  <p class="font-bold text-ink truncate">{{ user.name }}</p>
                </button>
              </div>
            }
          </div>
        }

        <!-- Create New User Button -->
        @if (!showCreateForm()) {
          <div class="text-center">
            <button
              (click)="showCreateForm.set(true)"
              class="sticker border-dashed border-4 title-fun text-xl text-grape px-10 py-5"
            >
              <span class="icon-wiggle">➕</span> Stwórz nowy profil
            </button>
          </div>
        }

        <!-- Create User Form -->
        @if (showCreateForm()) {
          <div class="w-full sticker sticker-static p-6 max-w-4xl mx-auto">
            <h2 class="title-fun text-2xl text-center mb-4 text-ink">Nowy profil</h2>

            <!-- Two columns: the live avatar preview on the left, name input and the
                 randomize button on the right. The trait pickers sit full-width below;
                 the editor's own randomize button is hidden (see hideRandomize). -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-8 items-center mb-4">
              <div class="flex justify-center">
                <!-- The trait editor only draws thumbnails, so this preview is the
                     only place the player sees the face they are building. -->
                <div class="w-38 h-38 sm:w-44 sm:h-44 rounded-full bg-grape/15 border-[3px] border-ink ring-4 ring-grape/40 flex items-center justify-center overflow-hidden">
                  <app-svg-avatar [config]="draftAvatar()" [idsPrefix]="'draft-avatar'" />
                </div>
              </div>
              <div class="flex flex-col gap-3">
                <div>
                  <label for="new-user-name" class="block text-sm font-bold text-ink/80 mb-1">Twoje imię</label>
                  <input
                    id="new-user-name"
                    type="text"
                    [value]="newUserName()"
                    (input)="onNameInput($event)"
                    placeholder="Wpisz swoje imię..."
                    class="input-fun"
                  />
                </div>
                <button type="button" (click)="avatarEditor.randomize()" class="btn-chunky btn-chunky-ghost w-full">
                  🎲 Losuj wygląd
                </button>
              </div>
            </div>

            <!-- Trait pickers, full width -->
            <div class="mb-4">
              <app-avatar-editor
                #avatarEditor
                [config]="draftAvatar()"
                [idsPrefix]="'editor'"
                [hideRandomize]="true"
                (changed)="onAvatarChanged($event)"
              />
            </div>

            <!-- Action Buttons -->
            <div class="flex gap-3">
              <button
                (click)="showCreateForm.set(false)"
                class="btn-chunky btn-chunky-ghost flex-1"
              >
                Anuluj
              </button>
              <button
                (click)="createUser()"
                [disabled]="!newUserName().trim()"
                class="btn-chunky btn-grape flex-1"
              >
                Utwórz ✓
              </button>
            </div>
          </div>
        }

        <!-- Leaderboard Link -->
        <div class="text-center mt-8">
          <a routerLink="/leaderboard" class="chip bg-sunshine text-ink transition-transform hover:-translate-y-0.5">
            🏆 Zobacz tablicę wyników
          </a>
        </div>
      </div>
    </div>
  `,
})
export default class UserSelectComponent {
  private userService = inject(UserService);
  private router = inject(Router);

  /**
   * Live view of the saved profiles. Derived from the service signal instead of
   * a local copy: UserService loads synchronously from localStorage, so there is
   * nothing to wait for, and a copy could only ever drift out of sync.
   */
  readonly users = computed(() => this.userService.users());
  readonly showCreateForm = signal(false);
  readonly newUserName = signal('');
  readonly confirmDeleteId = signal<string | null>(null);

  /**
   * Avatar being designed for the profile about to be created.
   *
   * `id` and `name` are placeholders until save: the editor needs a complete
   * config to render, but neither value is meaningful before the player exists.
   */
  readonly draftAvatar = signal<AvatarConfig>({
    id: 'draft',
    name: '',
    ...defaultAvatarTraits(),
  });

  selectUser(user: UserProfile): void {
    this.userService.setActiveUser(user);
    this.router.navigate(['/subjects', user.id]);
  }

  /** Open the profile editor for an existing player. */
  editUser(user: UserProfile): void {
    this.router.navigate(['/profile', user.id]);
  }

  /** Delete a profile (and its stats) after the inline confirm. */
  deleteUser(id: string): void {
    this.userService.deleteUser(id);
    this.confirmDeleteId.set(null);
  }

  /** Apply an edit from the avatar editor. */
  onAvatarChanged(config: AvatarConfig): void {
    this.draftAvatar.set(config);
  }

  /** Typed handler for the name field (avoids `$any` in the template). */
  onNameInput(event: Event): void {
    this.newUserName.set((event.target as HTMLInputElement).value);
  }

  createUser(): void {
    const name = this.newUserName().trim();
    if (!name) return;

    // The draft carries the traits the player picked; only its identity is
    // still a placeholder.
    const draft = this.draftAvatar();
    const avatarConfig: AvatarConfig = {
      ...draft,
      id: crypto.randomUUID(),
      name,
    };

    const user = this.userService.createUser(name, avatarConfig);
    this.router.navigate(['/subjects', user.id]);
  }
}