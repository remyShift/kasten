# Kasten

A local companion to an Obsidian vault: it reads the vault, shows it as a drawer of index cards, and answers questions about it.

## Vault

**Vault**:
The folder of markdown files the user keeps with Obsidian, and the only source of truth.

**Note**:
One markdown file of the **Vault**, titled by its file name.
_Avoid_: card, file, page, document

**Drawer**:
A top-level grouping of **Notes**, defined by a folder; every **Note** belongs to at most one.
_Avoid_: territory, category, section

**Daily note**:
A **Note** whose name is a date in the vault's daily format.
_Avoid_: journal entry, day note

**Shelf**:
A list of the **Notes** of one folder, shown on the **Desk**; a **Note** on a **Shelf** whose name starts with a past date is overdue.
_Avoid_: queue, watchlist

**Version**:
The fingerprint of a **Note**'s content as read; an edit is saved only if the **Note** still has the **Version** it was read at.
_Avoid_: revision, etag

**Checkbox**:
A list item of a **Note** written with a box, `- [ ]` or `- [x]`, ticked or not; it lives inside its **Note** and is never a **Task**.
_Avoid_: task, todo, checklist item

**Template**:
A **Note** whose variables (`{{title}}`, `{{date}}`, `{{time}}`) are filled in, in Obsidian's syntax, to start a new **Note**: the daily template for a **Daily note**, the capture template for a quick capture or a **Draft**, the task template for a new **Task**.

**Capture**:
A **Note** written quickly from the app, title and text, into the **Capture folder**.
_Avoid_: quick note, fleeting note

**Capture folder**:
The folder where quick captures and accepted **Drafts** land.
_Avoid_: inbox (unless the user's own folder is called that)

## Projects

**Project**:
A subfolder of the projects folder, or a folder the config pins, shown as a **Board**; its **Project note** (named like the folder) holds its own settings.
_Avoid_: workspace, space

**Pinned project**:
A folder of the **Vault** the config gives a header tab of its own, by name and folder only, shown as a **Drawer** of that folder; following its notes over time is a **Plugin**'s.
_Avoid_: favourite, starred project

**Task**:
A **Note** of a **Project** with a `status` property; its other properties are the user's own.
_Avoid_: card (the shape a **Task** takes on the **Board**), ticket, issue, todo

**Sub-task**:
A **Task** whose `parent` property links to another **Task** of the same **Project**; it shows on the **Board** as a card of its own, in the column of its own status.

**Board**:
A **Project**'s **Tasks** in columns, one column per status, ten at most (ADR 0027); a **Task** in the last of the board's own columns shown is done.
_Avoid_: kanban (the name of the view, not of the thing)

**Task template**:
The **Template** a new **Task** of a **Project** starts from: the **General template**, completed by the one its **Project note** links to unless the config wants one template for every **Task**; either alone when there is only one, else none.

**General template**:
The **Task template** every **Project** shares: the note the config names, else the note named after the task template in the vault's language at the root of the projects folder.
_Avoid_: shared template, common template

**Project notes**:
The **Notes** of a **Project** that are not **Tasks**, its **Project note** first; they open in the **Panel** to be read and edited.
_Avoid_: docs, pages

**Panel**:
The side of a **Board** where one of its **Tasks** or **Project notes** opens, its address in the page's URL, to be read and edited without leaving the **Board**; on a narrow page it takes the **Board**'s place until it is closed.
_Avoid_: modal, dialog, side peek

**Timeline**:
A **Project**'s **Tasks** placed along the days by their start and end dates, a year at most on either side of today; the undated ones, and those dated only beyond that year, are listed apart.
_Avoid_: gantt, roadmap

**Date format**:
How the **Vault** writes the dates of its properties, in Obsidian's tokens (`DD-MM-YYYY`): the one the config names, else the one deduced from the **Notes** (ADR 0048). `YYYY-MM-DD` is read whatever it is.
_Avoid_: daily format (the path of a **Daily note**), date locale

**Obsidian view**:
A **Project**'s Bases file, which shows the same **Tasks** as the **Board** inside Obsidian.
_Avoid_: base (Obsidian's word for any such file)

**History**:
The dated list of the statuses a **Task** went through, kept in its `history` property, one `<day> <status>` each, the day in the vault's date format or in `YYYY-MM-DD`.
_Avoid_: log, changelog

## Links

**Link**:
A wikilink written in a **Note**, pointing to a target name that may or may not match a **Note**.
_Avoid_: reference, edge

**Unresolved link**:
A **Link** whose target matches no **Note**: the target is a **Note** still to write.
_Avoid_: broken link, dead link

**Backlink**:
A **Link** from another **Note** to this one.
_Avoid_: incoming reference, citation

**Hub**:
A **Note** with many **Backlinks**.

**Orphan**:
A **Note** with no **Backlink** and no resolved outgoing **Link**.
_Avoid_: lonely note, dangling note

**Unreferenced note**:
A **Note** with no **Backlink**, whatever its outgoing **Links**.

**Neighbour**:
A **Note** close in meaning to another one, found by semantic search, with no **Link** between them.
_Avoid_: related note, similar note

## Plugins

**Plugin**:
A folder in `plugins/` under Kasten's data folder, put there by hand or installed from the **Registry**, run in a sandboxed frame; it reads and changes only the **Notes** of the folder its settings give it (ADR 0031), their properties alone unless it speaks API v2 (ADR 0035).
_Avoid_: extension, add-on, app

**Plugin tab**:
The header tab an active **Plugin** adds, with the label and the folder set on the settings page.
_Avoid_: plugin page, custom view

**Registry**:
The repository whose index lists the **Plugins** Kasten offers to install, each version pinned to the hash of the files reviewed before it was merged (ADR 0033); it also holds the source of the official ones, those of Kasten's author (ADR 0036).
_Avoid_: store, catalog, npm

**Marketplace**:
The part of the settings page that lists the **Registry**'s **Plugins** and installs, updates or removes one on the user's click.
_Avoid_: plugin store, browse page

## Pages and actors

The interface shows plainer names than the terms below: the **Desk**'s tab reads "Home" ("Accueil" in French), the page of the **Drawers** "Folders" ("Dossiers"), the **Corkboard** "Graph" ("Graphe"), the page of the **Projects** "Projects" ("Projets"), the **Archivist** "Assistant" ("Assistant") and the **Registers** "Statistics" ("Statistiques"). Code, tab ids and docs keep the terms.

**Desk**:
The home page: what matters this morning across the **Vault**.
_Avoid_: dashboard, home

**Vault dialog**:
What every page shows in its place while no **Vault** is open: it asks for the **Vault** folder and cannot be dismissed until one is given.
_Avoid_: onboarding, setup page, wizard

**Corkboard**:
The graph view, centred on one **Note**: by **Links**, the **Notes** a number of **Links** away, or by folders, the **Notes** of the centre's folder or a folder above it; the whole **Vault** from either. The closest and most linked first, up to a cap (ADR 0034). Zoomed out, a **Note** is drawn as a pin; zoomed in, as its card.
_Avoid_: graph, map

**Registers**:
The statistics page.
_Avoid_: stats, analytics

**Archivist**:
The assistant that answers questions from the **Vault** and proposes **Drafts**.
_Avoid_: assistant, bot, Jarvis, AI

**Mode**:
How the **Archivist** answers: by search only (the **Notes** found, no model), with a local model, or with Claude; a mode is offered only when it is configured.
_Avoid_: engine, backend, provider

**Source**:
A **Note** an answer was written from: cited when the answer links to it, consulted otherwise.
_Avoid_: reference, citation (a **Backlink** is a citation between **Notes**)

**Draft**:
A **Note** proposed by the **Archivist**, written to the **Capture folder** only once the user accepts it.

**Activity**:
How many **Notes** were touched on each day.

**Creations**:
How many **Notes** first appeared on each day: the commit that added them, else their file's birth time. The loan card stamps them by month (ADR 0026).
_Avoid_: new notes, additions
