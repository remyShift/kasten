# A pinned project's statuses take their colour from the config

A pinned project's cards and status counts are coloured by status, so a glance at a day tells what moved. A colour only helps when it means something: a refusal in red, an interview in green. The app knows no status by name (ADR 0003), so the meaning comes from the user: a pinned project may give, by status as the tasks write it, a colour picked from a named palette (`colors: { "Rejected": "red" }`). The palette names stand for the site's tokens (`orange`, `blue`, `green`, `purple`, `grey`, `ochre`, `teal`, `red`), so a picked colour follows the design system and its contrast rules. A status the config leaves out takes the colour of its position among the columns, as drawers do.

ADR 0021 decides to move `colors` from the config to the project note, the `Status: colour` list ADR 0020 reads for the board; until that change lands, the config still holds them.

## Considered Options

- **Colours by position only:** rejected. The colour of a status depends on how many columns come before it, so it carries no meaning, and "Rejected" may well come out green.
- **Any CSS colour in the config:** rejected. A raw colour escapes the tokens and the dark mode, and a typo gives no colour without a word.
- **Guessing colours from the status names:** rejected by ADR 0003. No list of words covers every language and every vault.

## Consequences

- `colors` names statuses as the tasks write them: a status renamed in the notes but not in the config falls back to its position, as `followUp` stops counting it.
- A name outside the palette is refused when the config loads, like any other wrong value.
- Adding a colour to the palette means a token in `globals.css`, a name in the config schema and a line in the README.
