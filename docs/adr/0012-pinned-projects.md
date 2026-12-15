# A pinned project is any folder the config gives a tab

Some projects are followed every day rather than once in a while: a job search a routine feeds each morning, a reading list. The config pins such a project as a header tab of its own (`projects.pinned`, a list of `{ label, folder, view, followUp }`), and a tab exists only when it is configured, as for the archivist's modes. A pinned project names a folder of the vault, inside the projects folder or anywhere else, since the tools that write notes for the user (a scheduled routine, an import) often keep their output in a folder of their own. That folder is read as a project in every way ADR 0010 describes: its tasks are the notes inside it with a `status` property, its project note is `<folder>/<name>.md`, its columns come from that note, then the config, then the defaults. Property changes are accepted for a note the index holds inside a project of the projects folder or inside a pinned folder, and nowhere else.

ADR 0021 reduces a pinned tab in the config to `{ label, folder }`: the view it opens on and its follow-ups now live in the project note.

ADR 0031 turns a pinned tab into a drawer of its folder: the views below moved into the Tracking plugin (in the registry's repository since ADR 0036), and property changes are accepted for the projects folder only, since a pinned tab changes no note and a plugin writes through its own route.

A pinned project's views read the tasks, their properties, their `history` list and their note's modification time, and change a status only through the single writer: the tasks grouped by the day they arrived (the date of the first entry, else the note's modification date), the status changes of every task day by day, and the follow-ups due, the tasks still in a status the tab gives a number of days once that many days have passed since they entered it. A status changed outside the app has no entry: the views date it by the note's modification time and mark it as such.

## Considered Options

- **Pinning a project by name, inside the projects folder only:** rejected. A routine's output would have to move into the projects folder, so the vault's layout would follow the app's rule instead of the user's.
- **A settings page in the app to pin projects:** rejected for now. It would be a second writer, outside the vault and outside ADR 0002, for a list that rarely changes; the config file already holds every other choice.
- **A page made for job searches:** rejected by ADR 0003. A job search is a project like any other, with its own columns and properties, and the same views serve a reading list or a pipeline of talks.

## Consequences

- Listing the projects covers the projects folder only: a pinned folder outside it shows in its own tab and nowhere else.
- A tab's address is its label made into a slug (`/pinned/job-search`): renaming the tab changes its address.
- A pinned folder with no note in it gives a page that says what to create, not an error.
- `followUp` names statuses as the tasks write them: a status renamed in the notes but not in the config is never due.
- `folder` is matched as written, case included, as for shelves, and a folder the index never reads (hidden, or with a `.` or `..` segment) is refused when the config loads.
- The write guard reads the path as text and the writer follows symlinks, so it also requires a note the index holds: the index never holds a symlink, which could otherwise lead a change to any note of the vault.
- A task without history is dated by its note's last change until its first status change from the app, which starts its history with that day: a tool that creates tasks should write their first entry.
