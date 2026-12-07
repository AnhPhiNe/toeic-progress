# Solid buttons, white text (proposal 2026-12-07)

Every button solid again with white text, a darker shade of each hue (same hue; saturation kept, capped at .85 for violet), lightest shade with white text >= 4.6:1 (WCAG AA needs 4.5). Lip = same hue, lightness -11 points. Gold keeps dark text #2f3a33 (7.66:1). Dots, bars, art, chips, tints keep today's bright `--rd-*` tokens.

| Hue | Base (button bg) | Lip | White-text ratio | Today's bright token |
|---|---|---|---|---|
| pink | #d23a62 | #a02848 | 4.64 | --rd-pink #ff7a9c (2.47) |
| green | #348442 | #245c2e | 4.64 | --rd-green #46b35a (2.67) |
| violet | #7e57f1 | #5a3cb8 | 4.65 | --rd-violet #a78bfa (2.72) |
| blue | #1879c0 | #125a8e | 4.63 | --rd-blue #1c8fe3 (3.45) |
| orange/fire | #b85b15 | #86420f | 4.62 | --rd-fire #e2701a (3.20) |
| gold | #ffc83d (unchanged) | #d99a00 (unchanged) | dark text 7.66 | --rd-gold |

Green is a touch lighter than the #2a7d3c target (5.13); #2a7d3c also passes if a deeper green is preferred.

## CSS variables that would change (`frontend/src/shared/ui/rd/rd.css`, `:root`)
- Keep `--rd-pink-btn: #d23a62; --rd-pink-btn-d: #a02848` as is.
- Replace the four `*-soft-*` groups with solid pairs:
  - `--rd-green-btn: #348442; --rd-green-btn-d: #245c2e`
  - `--rd-violet-btn: #7e57f1; --rd-violet-btn-d: #5a3cb8`
  - `--rd-blue-btn: #1879c0; --rd-blue-btn-d: #125a8e`
  - `--rd-fire-btn: #b85b15; --rd-fire-btn-d: #86420f`
  and every rule using `--rd-X-soft-bg / -ink / -lip` becomes `background: var(--rd-X-btn); color: #fff; box-shadow: 0 Npx 0 var(--rd-X-btn-d)`.
- `.rd-btn` default (rd.css l.~29): `--rd-btn` fallback `--rd-green-btn`, ink `#fff`, lip `--rd-green-btn-d` (this restores the solid green "+ Ghi điểm" in rd-sidebar.css `.rd-side__cta`).
- `.rd-btn--violet`, `.rd-btn--blue` modifiers: point to the new `-btn` pairs, ink `#fff`.
- Selected chips (`.rdp-tiles button.is-on`, `.rdw-parts button.is-on`, `.rde-ptiles [aria-pressed]`, `.st-chip[aria-pressed]`) and StreakChip.tsx (`bg-[#e2701a] text-white` -> `--rd-fire-btn`) use the same pairs.
- Sidebar count badge (rd-sidebar.css `.rd-side__it em`) stays `--rd-pink-btn`, white.
- Hard-coded: ConnectionBanner.tsx `#46b35a` / `#2f8a42` -> `#348442` / `#245c2e` if it carries white text.
- Unchanged: `--rd-green/-d/-l`, `--rd-violet*`, `--rd-pink*`, `--rd-blue*`, `--rd-fire`, `--rd-gold*`.
