# The config orders and hides the header tabs by id

The header drew its six sections in a fixed order, then the pinned tabs (ADR 0012) and the plugin tabs (ADR 0031) in the config's order, and showed every one of them: a user who never opens the corkboard kept its tab, and one who lives in a pinned folder could not put it first. A new config key, `tabs: { order, hidden }`, holds both choices as lists of tab ids, and the settings page edits it in one list of every tab, dragged into place or moved with the arrow keys of its handle, each with a box that shows or hides it (ADR 0018). A section's id is its name (`desk`, `drawer`, `corkboard`, `projects`, `archivist`, `registers`), a pinned tab's is `pinned:` and its folder as the index reads it (no leading or trailing slash, composed Unicode), a plugin's is `plugin:` and its id. The header shows the tabs `order` names first, in its order, then the others in their own order, and leaves out those `hidden` names. Any tab may be hidden, all of them included: a hidden tab's pages stay where they were and open from their address, the name plate still opens the desk, and the settings button is not a tab, so the page that brings a tab back is always one click away.

## Considered Options

- **Naming a pinned tab by its label, its slug or its position:** rejected. A label is renamed, two labels can make one slug, and a position shifts when another folder is unpinned; the folder is what the tab is.
- **One list of `{ id, hidden }` entries:** rejected. Two lists of strings are easier to write by hand, and a later version can add to either without changing the shape of the other.
- **Keeping at least one tab visible:** rejected. The name plate and the settings button already keep the site usable with none, and a rule the config file could still break by hand would need a second rule for that case.
- **Hiding a pinned or plugin tab by removing it:** rejected. Unpinning drops the folder from the config, and deactivating a plugin drops its settings; hiding keeps both and only takes the tab off the header.

## Consequences

- A tab the order does not name, a folder pinned or a plugin activated since, comes last and shown: nothing new is hidden without the user asking.
- An id no tab has any more, a folder unpinned or a plugin deactivated, is skipped when read and stays in the file until the settings page next writes the list, which writes the ids of the tabs it lists and no others.
- Changing a pinned tab's folder changes its id: the tab loses its place and its hidden state, and comes last, shown.
- A folder pinned twice gives two tabs with one id: they move and hide together, and the settings page shows them as one row.
- The settings page writes `tabs` only once the list is moved or a box changed; keys it does not know under `tabs` are kept.
- `tabs` is a new config key: an earlier version ignores it and keeps it when it saves (ADR 0030).
