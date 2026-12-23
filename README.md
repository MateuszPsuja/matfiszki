# matFiszki

**Live demo:** https://mateuszpsuja.github.io/matfiszki/

Aplikacja do nauki matematyki dla dzieci — quizy z dodawaniem, odejmowaniem, mnożeniem i dzieleniem, z avatarami i efektami dźwiękowymi.

Każde pytanie generowane jest od nowa (liczby 1–100), a quiz kończy się dopiero, gdy każde pytanie zostanie poprawnie odpowiedziane raz. Wszystkie dane zapisują się w `localStorage` przeglądarki — bez konta, serwera i śledzenia.

## Zrzuty ekranu

| Profile | Wybór tematu |
| --- | --- |
| ![Profile](docs/screenshots/users.png) | ![Tematy](docs/screenshots/subjects.png) |

| Wielkość talii | Quiz |
| --- | --- |
| ![Wybór talii](docs/screenshots/deck.png) | ![Quiz](docs/screenshots/quiz.png) |

| Wynik końcowy | Tablica wyników |
| --- | --- |
| ![Podsumowanie](docs/screenshots/summary.png) | ![Leaderboard](docs/screenshots/leaderboard.png) |

## Funkcje

- Profile dzieci z konfigurowalnymi avatarami.
- 5 tematów matematycznych: dodawanie, odejmowanie, mnożenie, dzielenie i mixed.
- Pytania generowane losowo przy każdym podejściu — bez powtórzeń w talii.
- Po jednym pytaniu z 4 odpowiedziami do wyboru (dokładnie jedna poprawna).
- Błędna odpowiedź wraca do talii — quiz kończy się, gdy każde pytanie zostanie poprawnie odpowiedziane raz.
- Dobór wielkości talii: Mało (10), Średnio (25), Dużo (50) pytań, ograniczone wielkością puli pytań tematu.
- Tryb Super Łatwo: wszystkie liczby w pytaniu (składniki i wynik) nie przekraczają 10 — talia ma max 10 pytań, ograniczoną pulą łatwych pytań tematu (mnożenie 5, dzielenie 8).
- Timer, licznik błędów i punktacja (skuteczność przy pierwszej próbie).
- Efekty dźwiękowe generowane przez Web Audio API (bez plików audio) i fanfara na ekranie wyników.
- Najlepsze wyniki, historia quizów i leaderboard.
- Wszystkie dane zapisywane w `localStorage` (prefiks `matfiszki-`) — nic nie opuszcza urządzenia.

## Tematy

| Temat | Zakres |
| --- | --- |
| ➕ Dodawanie | sumy liczb 1–50, wynik do 100 |
| ➖ Odejmowanie | liczby 2–100, wynik od 1 |
| ✖️ Mnożenie | tabelka mnożenia 2–10 |
| ➗ Dzielenie | dzielenie dokładne, dzielnik i iloraz 2–10 |
| 🎲 Mixed | wszystkie działania na raz |

Pule pytań: dodawanie 1275, odejmowanie 4950, mnożenie 45, dzielenie 81 — dlatego „Dużo" dla mnożenia pokazuje 45, a nie 50.

W trybie Super Łatwo zakresy się zwężają (wszystko ≤ 10): dodawanie — sumy do 10 (pula 25), odejmowanie — odjemna 2–10 (pula 45), mnożenie — iloczyn do 10 (pula 5), dzielenie — dzielna do 10 (pula 8).

## Uruchomienie

```bash
npm install
npm start
```

Aplikacja dostępna pod adresem http://localhost:4200.

```bash
npm run build   # produkcyjny build do dist/matfiszki
npm test        # testy jednostkowe (Vitest)
```

## Technologie

- Angular 21 (standalone components, signals)
- Tailwind CSS 4
- Vitest

## Inspiracja i licencja

Projekt bazuje na [fiszkach](https://github.com/MateuszPsuja/fiszki) — aplikacji do nauki słówek angielskich. Licencja MIT, patrz [LICENSE](LICENSE).