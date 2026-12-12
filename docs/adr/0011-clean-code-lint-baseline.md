# Clean code rules are enforced by ESLint over a suppressions baseline

Most of the code is written by an agent, and the owner's clean code conventions lived only in personal notes, so nothing checked them. They are now ESLint rules in `eslint.config.mjs`, next to the Next.js and React Compiler rules `eslint-config-next` already brought: function length (40 lines), parameters (3), nesting depth (2), file length (300 lines), cognitive complexity (15), nested ternaries, one-letter names, catch-all names (`data`, `info`, `manager`, `utils`...) in what the code declares (variables, functions, classes, class fields, parameters of named functions), magic numbers and duplicated strings, identical functions, dead stores and commented-out code, parameter mutation, flag arguments in named functions and in-place `sort()`/`reverse()`. Every rule is an error, since a warning is ignored by agents and people alike. Tests, e2e specs and config files skip the length, magic number and duplicated string rules: a `describe` is long by nature and a literal expectation reads better than a constant. The 700 violations already in the code were frozen with `eslint --suppress-all` into `eslint-suppressions.json`, counted per file and per rule: a file that gains one more violation of a rule fails with all of them, and a fixed violation fails the lint until `--prune-suppressions` removes its entry, so the baseline can only shrink.

## Considered Options

- **Biome:** rejected. Its `noMagicNumbers` takes no options, a rule like the flag argument one needs a GritQL plugin instead of a selector, and it would replace the Next.js and React Compiler rules rather than add to them.
- **Fix every violation before enabling the rules:** rejected. 700 violations across 109 files, mostly one-letter names and magic numbers, is a rewrite of the codebase in one change, in conflict with every branch in flight.
- **Warnings for the existing code, errors later:** rejected. Warnings pile up unread and give no signal on new code.

## Consequences

- Object keys, destructuring and inline callbacks are left out of the catch-all name and flag argument rules: their shape is often set by an API or a library (`{ data }`, `onOpenChange(open: boolean)`).
- Some conventions have no reliable rule and stay in `CLAUDE.md` and review: top-down order (callers above callees), the Law of Demeter with its data structure exception, one level of abstraction per function.
- A threshold becomes a target: a function split only to pass under 40 lines, or a constant named after its value, satisfies the rule and misses the point. `CLAUDE.md` states the intent behind both.
- Moving or renaming a file drops its suppressions, so its old violations have to be fixed or suppressed again in the same change.
- A branch started before the baseline adds files the baseline does not know: they have to pass the rules before merging.
