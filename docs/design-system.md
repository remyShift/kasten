# Design system: "Le Fichier"

The site looks like a filing cabinet: drawers, index cards, ruled paper, kraft folders, rubber stamps, a corkboard. Styling is Tailwind CSS v4, configured in CSS only. This page is for anyone, human or agent, who styles a component.

## Neo-brutalism

The cabinet is drawn neo-brutalist: sharp, flat, nothing blurred.

- **No radius.** Every corner is square: there is no radius token, so only Tailwind's static `rounded-none` and `rounded-full` still compile, and neither goes on a box. A round thing is a drawn object (a pin, an SVG dot), never a box.
- **Raised or flat.** What stands off the desk (the main sheet, kraft folders, pile and board cards, popovers, dialogs, buttons, the header's controls and plate) has a 2px `ink` border and a solid black shadow offset down and right. Everything else (fields, segmented toggles, a list's plain cards) stays flat with its thin `line` border; the items of a dense list the reader opens one by one (a drawer's notes and subfolders) keep their border but stand on a `shadow-dense`. A box inside a raised box stays flat, unless it floats over it (the settings' sticky save bar, the timeline's empty note) or is moved by hand (a board card on its column).
- **Solid black shadows only.** A shadow is a block of `solid-shadow`, black in both themes, never a blur and never a colour, but one: a board card on a column its project colours casts its shadow in that colour (ADR 0020), through `shadow-raised shadow-(color:--status)`, the shadow utilities taking their colour from `shadow-(color:…)`. Orange is the accent and stays out of every other shadow. It is there at rest and reacts to the hover: 4px for surfaces, 6px when a surface lifts on hover, 8px for a dialog, 3px for a button, and 2px for an item of a dense list, 4px when it is hovered, so a drawer of a hundred notes stays quiet.
- **Buttons press.** A button stands on its shadow; hovered it slides 1px into it, pressed it sinks flat (`btn`, `icon-btn`). No transition: it snaps.

## Where things live

| File | Holds |
| --- | --- |
| `src/app/globals.css` | Tailwind import, the tokens (`@theme`), dark values, the base layer |
| `src/shared/ui/primitives.css` | The primitives: one class per recurring pattern (components layer) |
| `src/features/note/note-prose.css` | Rendered markdown of a note (`.note-prose`), which cannot take utilities |
| `src/shared/ui/drawer-colors.ts` | A colour from a position (a drawer among the drawers, a status among a project's), as a `var(--color-drawer-n)` |

Components use utilities and primitives in `className`. There are no CSS modules.

## Tokens

Tailwind's default palette, type scale, shadows, radii, tracking, leading and breakpoints are removed (`--color-*: initial` and so on): only the names below exist, so `bg-red-500` or `text-sm` do not compile to anything. Spacing keeps Tailwind's 4px scale (`p-4.5` is 18px).

- **Colours**: `desk` (the page), `card`, `ink`, `muted`, `line` (borders), `rule` (ruled lines), `accent` and `on-accent` (orange and the text on it), `accent-text` (orange text, readable on paper), `solid-shadow` (the black of every shadow, in both themes), `stamp`, `kraft`, `kraft-ink`, `kraft-line`, `placeholder`, `backdrop`, `paper-shade`. Materials: `metal-*` (name plate, paper clip), `cork`, `cork-frame`, `cork-frame-edge`, `cork-grain`, `cork-fleck`, `string`, `pin-edge`. Drawer colours: `drawer-1` to `drawer-7`, and `daily`; `alarm`, the red of a status the config colours red. Which ones change with the lamp is set by the dark block in `globals.css` (see Dark mode), not by this list.
- **Fonts**: `font-typewriter` (body), `font-grotesk` (titles, buttons, tabs), `font-serif` (note text), `font-hand` (handwritten remarks), `font-code` (code, the editor).
- **Type scale** in px: `text-11` to `text-48`. Sizes only; set the line height with `leading-*`: `leading-rule` (32px, one ruled line), `leading-none`, `tight`, `snug`, `cozy`, `normal`, `code`, or the spacing scale (`leading-10` is 40px).
- **Tracking**: `tracking-tighter`, `tight`, `wide`, `wider`, `widest`, `plate`.
- **Sizes**: `max-w-page` (1376px), `px-gutter` (32px), `min-h-control-sm|control|control-lg|control-xl` (36, 40, 42, 48px), `--spacing-rule` (32px).
- **Radii**: none (see Neo-brutalism).
- **Shadows** (Tailwind's default box, inset and text shadows are removed), all solid `solid-shadow` offsets: `shadow-paper` (the main sheet), `shadow-kraft` (a folder), `shadow-raised` (a raised card or popover), `shadow-pile` (a timeline bar), all 4px; `shadow-lift` (6px, a surface hovered), `shadow-dialog` (8px), `shadow-button` and `shadow-button-hover` (3px and 2px, a control at rest and hovered), `shadow-dense` and `shadow-dense-lift` (2px and 4px, an item of a dense list at rest and hovered), `shadow-plate` (the header's plate), `shadow-frame` (cork frame); `shadow-selected` (selected search result, an orange inset edge); `drop-shadow-pinned` (pinned cards, SVG).
- **Breakpoints** are max-width cut-offs, used as `max-*`: `max-sm` (640px and narrower), `max-md` (760), `max-lg` (900), `max-xl` (1000), `max-2xl` (1200). The site is desktop first; there is no mobile layout.
- **Z-index**: only `z-1` (a card raised on hover). Dialogs use the browser's top layer.

## Dark mode

The lamp (`src/features/shell/LampToggle.tsx`) sets `data-theme="dark"` on `<html>`, and a script in `src/app/layout.tsx` restores it before paint. Dark values override the same token names in `globals.css`, so `bg-card` is right in both themes with no `dark:` class. Today these change: `desk`, `card`, `ink`, `muted`, `line`, `rule`, `accent-text`, `stamp`, `kraft`, `kraft-ink`, `kraft-line`, `paper-shade`, `cork`, `cork-frame`; the others are the same in both themes. Give a new colour a dark value there when it should change with the lamp. The `dark:` variant exists (it follows `data-theme`) for the rare case a token cannot express.

## Primitives

Primitives sit in the components layer: any utility on the same element wins over them, so a primitive is adjusted in place (`btn mt-3.5`, `card px-5 py-4`).

| Class | What it is | Use it for |
| --- | --- | --- |
| `card` | Index card: card background, line border | Any boxed card; padding and coloured top edge are yours (`border-t-6`) |
| `kraft` | Kraft folder paper, its ink, a 2px ink border | Folders, the loan card, the date stamp, drafts, asides |
| `paper` | A card lifted off the desk (2px ink border, `shadow-paper`, positioned) | The main sheet of a page |
| `raised` | The 2px ink border and `shadow-raised`, after `card` (`card raised`) | A card that stands off the desk: the pile, a board card, a stat card, the settings' save bar |
| `ruled` | Ruled lines every 32px | With `paper`, or a dialog; shift the lines with `bg-position-[0_14px]` |
| `margin-rule` | The red margin line, at `--margin-rule` (52px by default) | Ruled sheets with a margin: `[--margin-rule:44px]` |
| `cork` | Cork board and its wooden frame | The corkboard |
| `eyebrow` | Small muted label (13px) | The label above a card or a list |
| `stamp` | Rubber stamp: stamp-coloured border and bold text | Counts and statuses; tilt and size are yours (`-rotate-5 text-28`) |
| `btn`, `btn-primary`, `btn-sm`, `btn-lg` | Card button with a 2px ink border on its shadow, the orange one, sizes 36 and 42px; hover and press move it into its shadow, while a `::before` keeps its hit area where it stood (so it is positioned and its `::before` is taken) | Every button or button-like link |
| `icon-btn` | Square button of the header: card, 2px ink border, icon centred (42px), pressed like `btn` | The lamp, the settings link |
| `raised-control` | A header control that is not a button: card, 2px ink border, `shadow-button`, still | The search field, the language toggle |
| `line-input` | Text written on the paper's line | The question fields |
| `field` | Boxed form field | Titles and texts of forms |
| `dotted-rows` | A dotted rule under each child | Stacked lists: the registers' lists, a pinned project's history (`*:last:border-b-0` drops the last rule) |
| `drop-target` | A dashed accent outline while a drag hovers it, once the element has `data-over` | The board's columns a card is dropped on, the rows of the columns dialog |
| `status-stamp` | A stamp in its status colour (`--status`, set inline), its ink mixed toward `ink` to read in both themes | A pinned project's statuses: the counts, the status select |
| `popover` | A card that opens under a `<summary>`, raised over the page (ink border, `shadow-raised`) | A list behind a button: a project's notes, the undated tasks of a timeline (`left-0 w-80`) |
| `ref-link` | A note link in a stacked list, coloured left edge | Backlinks, sources, neighbours (list with `*:-mt-px`) |
| `dialog` | Modal `<dialog>` over a dimmed desk (ink border, `shadow-dialog`) | Search, capture; set the top margin (`mt-[12vh]`) |
| `bg-ticks` (utility) | One tick per unit in the current colour | Counts drawn as ticks |

## Rules

- Use tokens and primitives; never a raw colour, shadow or font in a component. A one-off layout value (a grid template, `max-w-[34em]`) may be arbitrary.
- No CSS modules and no new global CSS. A new pattern used in two places or more becomes a primitive in `primitives.css`, with a one-line comment and a row in the table above. A pattern used once stays as utilities.
- A new token goes in `@theme` in `globals.css`, with a semantic name (what it is for, not what it looks like), its dark value if it follows the lamp, and a line in this page. Prefer an existing size or colour to adding a near duplicate.
- States go through variants on the element (`aria-[current=page]:`, `aria-selected:`, `has-checked:`, `data-[level=1]:`, `disabled:`) when the attribute is on that element anyway. A state the component already holds as a value (the corkboard's centre card) may pick between two complete class strings.
- `hover:` is a plain `:hover` (redefined in `globals.css`), so it also applies on touch screens, as the CSS did before Tailwind.
- When a child cannot take a class (markdown output, a line that only carries text), style it from the parent (`[&_a]:underline`, `*:-mt-px`); markdown goes in `.note-prose`.
- Class strings are complete literals: Tailwind finds them by scanning the source, so never build a class name from pieces (`'text-' + size`).
- Preflight is on. It resets margins, lists and headings: an element that needs spacing gets it explicitly.
