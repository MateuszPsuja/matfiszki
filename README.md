# Fiszki Mat

Aplikacja do nauki matematyki dla dzieci — quizy z dodawaniem, odejmowaniem, mnożeniem i dzieleniem, z avatarami i efektami dźwiękowymi.

![Fiszki Mat – ekran profilów](docs/screenshots/users.png)
![Fiszki Mat – quiz](docs/screenshots/quiz.png)
![Fiszki Mat – leaderboard](docs/screenshots/leaderboard.png)

## Funkcje

- Profile dzieci z konfigurowalnymi avatarami.
- 5 tematów matematycznych: dodawanie, odejmowanie, mnożenie, dzielenie i mixed.
- Pytania generowane losowo przy każdym podejściu — liczby 1–100, bez powtórzeń w talii.
- Po jednym pytaniu z 4 odpowiedziami do wyboru (dokładnie jedna poprawna).
- Dobór wielkości talii: Mało (10), Średnio (25), Dużo (50) pytań, ograniczone wielkością puli pytań tematu.
- Błędne odpowiedzi wracają do talii — quiz kończy się, gdy każde pytanie zostanie poprawnie odpowiedziane raz.
- Timer, licznik błędów i punktacja (skuteczność przy pierwszej próbie).
- Najlepsze wyniki, historia quizów i leaderboard.
- Wszystkie dane zapisywane w `localStorage` (prefiks `fiszki-mat-`).

## Tematy

| Temat | Zakres |
|---|---|
| ➕ Dodawanie | sumy liczb 1–50, wynik do 100 |
| ➖ Odejmowanie | liczby 2–100, wynik od 1 |
| ✖️ Mnożenie | tabelka mnożenia 2–10 |
| ➗ Dzielenie | dzielenie dokładne, dzielnik i iloraz 2–10 |
| 🎲 Mixed | wszystkie działania na raz |

## Uruchomienie

```bash
npm install
npm start
```

Aplikacja dostępna pod adresem http://localhost:4200.

```bash
npm run build
npm test
```

## Technologie

- Angular 21 (standalone components, signals)
- Tailwind CSS 4
- Vitest