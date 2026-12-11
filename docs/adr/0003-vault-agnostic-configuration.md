# The app knows nothing about a specific vault

The repository should be publishable and work with any Obsidian vault, and reorganising a vault must not require code changes. No path, folder name, date format or person name is hard-coded: settings come from a user config file outside the repository (`~/.config/kasten/config.json` or `KASTEN_CONFIG`), then from Obsidian's own settings in `.obsidian/`, then from generic defaults. Semantic search is any MCP server declared in the config, and tests run against a generic fixture vault.
