# Accessibility

Target: WCAG 2.1 AA. Checked on desktop and a 360 px mobile viewport, in light
and dark themes (screenshots in `docs/screenshots/`).

- Every form control has a visible label; errors are announced next to the
  field and focus moves to the first error.
- The live agent trace uses `aria-live="polite"` so screen readers hear each
  step as it happens.
- Full keyboard flow: tab order follows the visual order, focus rings are
  visible in both themes.
- Colour is never the only signal: budget states, risks and checklist
  priorities also carry text.
- Contrast is AA or better in both themes.
- `prefers-reduced-motion` disables the trace animation.
- No text smaller than 14 px for body content.

Known limits: the exported calendar file relies on the user's calendar app for
accessibility; the markdown export is plain text and screen-reader friendly.
