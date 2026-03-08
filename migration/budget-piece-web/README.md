# Budget Piece — Web Prototype (HTML/CSS/JS)

This is a **no-build-step** prototype to validate **UX + flow** quickly.

## What this is

- Pure **HTML + CSS + Vanilla JS**
- Stores data in **localStorage** (single JSON blob)
- No auth, no database, no API dependencies
- Designed to match the **Budget Piece UX/UI Contract**

## Pages

- `index.html` — Dashboard (current period)
- `pages/budgets.html` — All periods (tap to focus)
- `pages/expenses.html` — Master expense list (pill rows)
- `pages/cards.html` — Wallet stack + linked expenses
- `pages/rules.html` — Simple constraints / guardrails
- `pages/ai.html` — Reserved placeholder (fake AI review)
- `pages/settings.html` — Export + storage summary

## Run locally

### Option A: simplest
Open `index.html` directly in your browser.

### Option B: local server (recommended)
Some browsers restrict file:// storage behavior. Run a tiny server:

```bash
cd budget-piece-web
python3 -m http.server 8080
```

Then open:
- http://localhost:8080/index.html

## Data

- Stored under localStorage key: `bp_data_v1`
- Use **Export JSON** (Budgets or Settings) to download a snapshot.

## Notes

- The FAB is for **actions**, not navigation.
- The bottom pill bar is **navigation**, calm + non-intrusive.

---

## Author

Crafted with obsessive attention to detail by 🧙🏾‍♂️‍ [Amiel Terry](https://amielterry.me) & Arcane Systems LLC
