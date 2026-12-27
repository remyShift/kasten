# Design system: "Le Fichier"

The site looks like a filing cabinet: drawers, index cards, ruled paper, kraft folders, rubber stamps, a corkboard. Styling is Tailwind CSS v4, configured in CSS only. This page is for anyone, human or agent, who styles a component.

## Neo-brutalism

The cabinet is drawn neo-brutalist: sharp, flat, nothing blurred.

- **No radius.** Every corner is square: there is no radius token, so only Tailwind's static `rounded-none` and `rounded-full` still compile, and neither goes on a box. A round thing is a drawn object (a pin, an SVG dot), never a box.
- **Raised means clickable.** The 2px `edge` border on a solid black shadow, offset down and right, says the reader can click it: buttons, the header's controls and plate, pile cards, project folders, board cards, timeline bars, a drawer's subfolders and notes. What floats over the page keeps it too, as it is not on the desk (popovers, dialogs, the settings' save bar while it sticks over the sheet, its frame fading out once it rests at the sheet's foot, the timeline's empty note). Everything else lies flat: a card, a kraft folder or a sheet that cannot be clicked has no border and no shadow, and its paper alone sets it off the desk; a coloured top edge (`border-t-6`) stays. Fields keep their thin `line` border, and so does a box that would vanish into the card around it (a list editor's rows, a template slot). A dense list's items (a drawer's notes) keep their thin border on a 2px shadow, so a drawer of a hundred notes stays quiet.
- **Solid black shadows only.** A shadow is a block of `solid-shadow`, black in both themes, never a blur and never a colour, but one: a board card or a timeline bar whose column its project colours casts its shadow in that colour (ADR 0020), by pointing `pressable`'s `--press-shadow` at the column's `--status`. The accent stays out of every other shadow. 4px under a card, 8px under a dialog, 3px under a button, 2px under an item of a dense list.
- **Everything clickable presses.** It stands on its shadow; hovered it slides 1px into it, pressed it sinks flat (`btn`, `icon-btn`, `pressable`, `raised-control`). Nothing lifts off the desk on hover. No transition: it snaps.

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

- **Colours**: `desk` (the page), `card`, `ink`, `muted`, `line` (borders), `rule` (ruled lines), `accent` and `on-accent` (orange, purple with the lamp off, and the text on it), `accent-text` (accent-coloured text, readable on paper, and the top of the registers' scale of days), `edge` (the 2px border of what stands on a solid shadow: the ink, or the shadow's black with the lamp off), `solid-shadow` (the black of every shadow, in both themes), `stamp`, `kraft`, `kraft-ink`, `kraft-line`, `placeholder`, `backdrop`, `paper-shade`. Materials: `metal-*` (name plate, paper clip), `cork`, `cork-frame`, `cork-frame-edge`, `cork-grain`, `cork-fleck`, `string`, `pin-edge`. Drawer colours: `drawer-1` to `drawer-7`, and `daily`; `alarm`, the red of a status the config colours red. Which ones change with the lamp is set by the dark block in `globals.css` (see Dark mode), not by this list.
- **Fonts**: `font-typewriter` (body), `font-grotesk` (titles, buttons, tabs), `font-serif` (note text), `font-hand` (handwritten remarks), `font-code` (code, the editor).
- **The editor's inks** (`MarkdownEditor`): titles in `accent-text`, links in `drawer-2`, code in `stamp`, checkboxes in `drawer-3`, the markdown signs in `muted`; the rest is `ink`.
- **Type scale** in px: `text-11` to `text-48`. Sizes only; set the line height with `leading-*`: `leading-rule` (32px, one ruled line), `leading-none`, `tight`, `snug`, `cozy`, `normal`, `code`, or the spacing scale (`leading-10` is 40px).
- **Tracking**: `tracking-tighter`, `tight`, `wide`, `wider`, `widest`, `plate`.
- **Sizes**: `max-w-page` (1376px), `px-gutter` (32px), `min-h-control-sm|control|control-lg|control-xl` (36, 40, 42, 48px), `--spacing-rule` (32px).
- **Radii**: none (see Neo-brutalism).
- **Shadows** (Tailwind's default box, inset and text shadows are removed), all solid `solid-shadow` offsets: `shadow-raised` (what floats: a popover, the save bar), `shadow-dialog` (8px), `shadow-button` and `shadow-button-hover` (3px and 2px, a control at rest and hovered), `shadow-plate`, `shadow-plate-hover` and `shadow-plate-pressed` (the header's plate at rest, hovered and pressed), `shadow-frame` (cork frame); `shadow-selected` (selected search result, an accent inset edge); `drop-shadow-pinned` (pinned cards, SVG).
- **Breakpoints** are max-width cut-offs, used as `max-*`: `max-sm` (640px and narrower), `max-md` (760), `max-lg` (900), `max-xl` (1000), `max-2xl` (1200). The site is desktop first; there is no mobile layout. A panel open beside a board or a timeline takes its place from `max-lg` down (ADR 0041).
- **Height of the view**: `var(--view-height, 100vh)` for what is as tall as the window, such as a project's panel: the Obsidian plugin draws in a pane lower than its window, and sets the variable (ADR 0041).
- **Z-index**: only `z-1` (a card raised on hover). Dialogs use the browser's top layer.

## Dark mode

The lamp (`src/features/shell/LampToggle.tsx`) sets `data-theme="dark"` on `<html>`, and a script in `src/app/layout.tsx` restores it before paint. Dark values override the same token names in `globals.css`, so `bg-card` is right in both themes with no `dark:` class. Today these change: `desk`, `card`, `ink`, `muted`, `line`, `rule`, `accent`, `on-accent`, `accent-text`, `edge`, `stamp`, `kraft`, `kraft-ink`, `kraft-line`, `placeholder`, `paper-shade`, the `cork` tokens, `string`, the drawer colours and `alarm`; the others are the same in both themes. Give a new colour a dark value there when it should change with the lamp. The `dark:` variant exists (it follows `data-theme`) for the rare case a token cannot express.

Dark is [Dracula](https://draculatheme.com): its background is the desk, the cards stand one step lighter so that a button's black shadow shows on them, and its purple replaces the orange as the accent. An edge is black with its shadow, so both read as one block as they do in the light; a cream edge around a black shadow would draw the eye to the outline before the text. The drawer colours are Dracula's brighter ones, each kept to the hue a status is named after (`src/shared/ui/status-colors.ts`, and the plugins that read the same tokens): `drawer-1` stays orange though the accent is purple. `src/app/dark-palette.test.ts` holds the dark values to those hues and to a readable contrast on `desk`, `card` and `kraft`.

## Primitives

Primitives sit in the components layer: any utility on the same element wins over them, so a primitive is adjusted in place (`btn mt-3.5`, `card px-5 py-4`).

| Class | What it is | Use it for |
| --- | --- | --- |
| `card` | Index card: the card background, flat, no border | Any card; padding and coloured top edge are yours (`border-t-6`) |
| `kraft` | Kraft folder paper and its ink, flat, no border | Folders, the loan card, the date stamp, drafts, asides |
| `paper` | A sheet on the desk: the card background, flat, positioned | The main sheet of a page |
| `pressable`, `pressable-dense` | What the reader clicks: 2px edge border on a shadow `--press-depth` deep (4px, or 2px dense) in `--press-shadow` (black by default), pressed like `btn` with its `::before` hit area, measured from a top or left border thicker than 2px named in `--edge-top` or `--edge-left`; after `card` or `kraft`. In a card that is not a link, its one link takes `press-link` and stretches over the card, with the card's cursor; a part over it that opens nothing (a board card's chips) takes `press-still`, and pressing it does not sink the card. A link that holds a pressable and text beside it takes `press-group`, so hovering or pressing the text presses the card too | Pile cards, project folders, root notes, board cards, timeline bars; a drawer's subfolders and notes (`pressable-dense`) |
| `raised` | The 2px edge border and `shadow-raised`, after `card` (`card raised`) | A card that floats over the page without being clicked: the settings' save bar while it sticks, the timeline's empty note |
| `ruled` | Ruled lines every 32px | With `paper`, or a dialog; shift the lines with `bg-position-[0_14px]` |
| `margin-rule` | The red margin line, at `--margin-rule` (52px by default) | Ruled sheets with a margin: `[--margin-rule:44px]` |
| `cork` | Cork board and its wooden frame | The corkboard |
| `eyebrow` | Small muted label (13px) | The label above a card or a list |
| `stamp` | Rubber stamp: stamp-coloured border and bold text | Counts and statuses; tilt and size are yours (`-rotate-5 text-28`) |
| `btn`, `btn-primary`, `btn-sm`, `btn-lg` | Card button with a 2px edge border on its shadow, the accent one, sizes 36 and 42px; hover and press move it into its shadow, while a `::before` keeps its hit area where it stood (so it is positioned and its `::before` is taken) | Every button or button-like link |
| `icon-btn` | Square button of the header: card, 2px edge border, icon centred (42px), pressed like `btn` | The lamp, the settings link |
| `raised-control` | A header control that is not a plain button: card, 2px edge border, `shadow-button`; it presses when it is clicked itself, or when a button it holds that is not `aria-pressed` is | The search field, the language toggle |
| `line-input` | Text written on the paper's line | The question fields |
| `field` | Boxed form field | Titles and texts of forms |
| `folder-tab` | A tab standing on the sheet it opens, on the desk's colour, taller and on the card's once it is current (`aria-current="page"` on a link, `aria-selected` on a tab); the colour of its top edge is yours | The drawer's folders, the settings' three tabs |
| `dotted-rows` | A dotted rule under each child | Stacked lists: the registers' lists, a project's header lists (`*:last:border-b-0` drops the last rule) |
| `drop-target` | A dashed accent outline while a drag hovers it, once the element has `data-over` | The board's columns a card is dropped on, the rows of the columns dialog |
| `status-stamp` | A stamp in its status colour (`--status`, set inline), its ink mixed toward `ink` to read in both themes | A status or a tag in its colour: a board's column colours, a note's tags |
| `popover` | A card that opens under the `<summary>` of a `relative` `<details>`, raised over the page (edge border, `shadow-raised`) | A list behind a button: a project's notes, the undated tasks of a timeline (`left-0 w-80`) |
| `ref-link` | A note link in a stacked list, coloured left edge | Backlinks, sources, neighbours (list with `*:-mt-px`) |
| `dialog` | Modal `<dialog>` over a dimmed desk (edge border, `shadow-dialog`) | Search, capture; set the top margin (`mt-[12vh]`) |
| `bg-ticks` (utility) | One tick per unit in the current colour | Counts drawn as ticks |

## Rules

- Use tokens and primitives; never a raw colour, shadow or font in a component. A one-off layout value (a grid template, `max-w-[34em]`) may be arbitrary.
- No CSS modules and no new global CSS. A new pattern used in two places or more becomes a primitive in `primitives.css`, with a row in the table above, and a comment only for what its rules do not show (an order to keep, what the caller must set). A pattern used once stays as utilities.
- A new token goes in `@theme` in `globals.css`, with a semantic name (what it is for, not what it looks like), its dark value if it follows the lamp, and a line in this page. Prefer an existing size or colour to adding a near duplicate.
- States go through variants on the element (`aria-[current=page]:`, `aria-selected:`, `has-checked:`, `data-[level=1]:`, `disabled:`) when the attribute is on that element anyway. A state the component already holds as a value (the corkboard's centre card) may pick between two complete class strings.
- `hover:` is a plain `:hover` (redefined in `globals.css`), so it also applies on touch screens, as the CSS did before Tailwind.
- When a child cannot take a class (markdown output, a line that only carries text), style it from the parent (`[&_a]:underline`, `*:-mt-px`); markdown goes in `.note-prose`.
- Class strings are complete literals: Tailwind finds them by scanning the source, so never build a class name from pieces (`'text-' + size`).
- Preflight is on. It resets margins, lists and headings: an element that needs spacing gets it explicitly.
