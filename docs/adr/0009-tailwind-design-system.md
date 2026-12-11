# Styling is Tailwind CSS v4 over a closed set of tokens

The site was styled with ten CSS modules (about 2,200 lines) over a few CSS variables. The same values (card borders, kraft, stamps, buttons, ruled paper) were repeated module by module with small drifts. It moved to Tailwind CSS v4, configured in CSS (`@theme` in `src/app/globals.css`), through the `@tailwindcss/turbopack` loader that the installed Next.js documents. `docs/design-system.md` describes the result.

- **Closed theme.** Tailwind's default palette, type scale, shadows, radii and breakpoints are removed, so only the project's names compile. A value outside the system has to be added as a token on purpose, or written as an arbitrary value that stands out in review.
- **Dark mode by tokens.** Dark values override the same variables under `:root[data-theme='dark']`, so components carry no `dark:` classes and the lamp keeps working as before.
- **Primitives in the components layer, not React components.** The recurring patterns (card, kraft, ruled paper, stamp, button, field, dialog) are classes applied to many different elements (`button`, `a`, `Link`, `next/form`, `dialog`). A class composes with any element and is adjusted in place by utilities, which always win over the components layer; a wrapper component would need an `as` prop and props for each adjustment.
- **No class-merging dependency.** A utility always wins over a primitive (layer order), and two primitives on one element (`card kraft`) are settled by their order in `primitives.css`, so nothing needs `tailwind-merge`. Conditional classes are plain template strings or attribute variants.
- **Preflight is kept.** It is Tailwind's expected baseline; the defaults the design relied on (the browser's line height, dialog centring, list styles in notes, paragraph and legend spacing) are restored explicitly. The placeholder colour is Chrome's default (#757575) in every browser.
- **`hover:` is a plain `:hover`.** Tailwind's default `hover:` only applies where a pointer can hover; the modules applied hover rules everywhere, and the base `a:hover` underline would otherwise win on a tapped link.

## Consequences

- The type scale is named by pixel size (`text-13`) because the design uses eighteen sizes without a regular ratio; roles are carried by the primitives (`eyebrow`) rather than by size names.
- Buttons now share one hover and disabled look: the header and capture buttons gained the hover the others had, and the editor's disabled buttons use the same 0.5 opacity as the rest (0.6 before).
- Rendered markdown keeps a scoped stylesheet (`.note-prose`), since react-markdown output cannot take utilities.
