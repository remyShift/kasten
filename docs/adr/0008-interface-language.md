# The interface speaks French or English, from two typed dictionaries

The site's own text (labels, captions, jokes) exists in French and English. Each language is a plain dictionary module (`src/shared/i18n/fr.ts`, `en.ts`); `en` is typed as `Messages`, the shape of `fr`, so a missing or extra key fails the type check, and a test compares both shapes key by key, including the `Record`s the type cannot pin. Server components call `getMessages()`, which resolves the language once per request: the `kasten.lang` cookie if it names a known language, else the first of French or English in the browser's Accept-Language, else English. The root layout passes that language to a client provider, and client components read the dictionary with `useMessages()`. The header toggle calls a Server Action that sets the cookie; Next then renders the page again with it, `<html lang>` and the metadata included. Displayed dates and numbers follow the interface language; the vault's `locale` setting only names dated files and is unrelated.

## Considered Options

- **An i18n library (next-intl, react-i18next):** rejected. About 250 strings, two languages, no URL routing and no translation workflow: a library would bring message catalogs in JSON or ICU syntax, losing the typed formatter functions the dictionary already has, for features the site does not use. English plurals stay a one-line helper in `en.ts`.
- **A URL prefix per language (`/en/...`):** rejected. The site is local and single-user, its links are bookmarked and opened from Obsidian; the language is a preference, not part of the address.
- **The cookie written from the browser, then `router.refresh()`:** rejected for the Server Action, which validates the value, keeps the cookie `httpOnly` and refreshes in the same round trip.

## Consequences

- Reading the cookie and headers makes every page render at request time, which every page already did, since they read the vault.
- Client components rendered without the provider (unit tests) get French, as before languages existed.
- A component rendered both on the server and in the client (`NoteBody`) gets its strings as props, since it can use neither `getMessages` nor the provider.
- Vault content, the archivist's answers and its system prompt are not translated: the prompt is in English and tells the model to answer in the language of the question.
