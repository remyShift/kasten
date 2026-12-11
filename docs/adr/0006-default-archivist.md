# The Archivist's default mode comes from the user config

The Archivist has three modes: search only (no model), a local model behind an OpenAI-compatible endpoint, and `claude -p` on the user's own subscription. Which one is the default is a per-user choice, so it lives in the user config (`archivist.defaultMode`), never in the code. Without an `archivist` block the default is search only: the app never starts a model nobody asked for.

To make that choice, ten real questions were asked to a local model (Qwen 3.6 35B-A3B, Q4_K_M) and to Claude Haiku and Sonnet through `claude -p`, with the same excerpts from semantic search, and graded from 0 to 3. The one-off script that ran this comparison was removed once the choice was made: the archivist itself asks any question in each mode. Sonnet scored 25/30, Haiku 20/30, the local model 16/30. Latency was comparable (2 to 12 s per answer). A `claude -p` call costs about 10,000 input tokens of the subscription's quota, about 8,000 of which is the CLI's own system prompt and the user's global Claude Code configuration, against about 1,500 for the local model. The user who ran it chose Sonnet as default and the local model as fallback.

## Consequences

- Each excerpt is labelled with the note's real title and path, because the local model copied the search tool's section labels as note titles and produced links that did not resolve.
- The instruction to answer in the language of the question is repeated after the question, because Sonnet once answered a French question in English.
- Two questions failed for all three models because retrieval brought back the wrong excerpts: answer quality is bounded by the context, not only by the model.
- `claude -p` loads the user's global Claude Code configuration (CLAUDE.md, memory, hooks) even from an empty folder; `--bare` would avoid it but requires an API key. `ANTHROPIC_API_KEY` is removed from the environment of each call so the subscription is used, not the API.
