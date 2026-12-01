# Card Atlas best practices

## Purpose

This guide collects the habits that keep a Card Atlas project readable as it grows. It is the written source for the "How to use Card Atlas" gallery example (`howto`) and for the four scenario examples. Each rule below names the gallery example that demonstrates it. The rules are advice, not validation: nothing here changes the JSON contract.

## Rules

### BP-01 Choose the view

Why: one graph feeds every view, but each view answers a different question.
Do: use Note Board for free, spatial capture; Mind Map to unfold one topic from one root; Timeline for dated work. Geometry is per view, so arranging one view does not move the others.
Avoid: forcing a dated plan onto a Mind Map, or a free brainstorm onto a Timeline.
Example: `howto` (How to use Card Atlas).

### BP-02 One idea per note

Why: short notes are easy to move, link and group.
Do: a title of about six words, a one-sentence summary, and details in the Detail document.
Avoid: pasting several topics into one card or putting long text in the summary.
Example: `notes-journal` (Notes and journal).

### BP-03 Few, lowercase-hyphen tags

Why: a small tag vocabulary stays searchable.
Do: `design-review`, `weekly`.
Avoid: one-off tags, mixed case, spaces (`Design Review!`).
Example: `notes-journal`.

### BP-04 Groups by phase or component

Why: groups give structure without extra links.
Do: name groups with nouns, add a one-sentence description, nest at most three levels. Each outermost project-board group becomes one Timeline node whose dates come from its member notes; subgroups are annotations. Use a group arrow when a note concerns the whole group: that note stays outside the group and becomes a filter chip on the Timeline (groups no note links to fall under Other). To add a phase around existing groups, select them whole and press "Wrap in parent group" ("Gộp thành nhóm cha").
Avoid: deep nesting, verbs as names, one group per note.
Examples: `system-architecture`, `project-plan`.

### BP-05 Relations carry meaning

Why: a labelled edge explains itself.
Do: verb labels ("calls API"); types `calls`, `event`, `dependency` with a consistent line style; keep Mind Map branches (structure) apart from references (cross-links).
Avoid: unlabelled arrows everywhere, mixing line styles for the same meaning.
Example: `system-architecture`.

### BP-06 Timeline states a goal

Why: a dated board needs a destination.
Do: put the goal and deadline in the Timeline title and description; use ranges for work and points for milestones; keep status current and filter by status.
Avoid: stale statuses, and undated notes mixed in without a reason.
Example: `project-plan`.

### BP-07 Node boards for detail

Why: a note with many sub-notes clutters the Timeline.
Do: open a node board when a Timeline note needs more than three sub-notes; stay one level deep; use a Mind Map inside for breakdowns; use View all to review.
Avoid: nesting boards inside boards, using a board for two sub-notes.
Example: `project-plan` (the design note).

### BP-08 Status, comments, pins

Why: decisions should outlive the conversation.
Do: set status, record decisions as dated comments, pin finished reference notes (pinned notes are read-only).
Avoid: editing a pinned reference note instead of unpinning it deliberately.
Examples: `notes-journal`, `system-architecture`.

### BP-09 Structured documents

Why: scannable documents are used more.
Do: headings, short lists, tables, alerts, code and Mermaid; start from the "Detail components" sample.
Avoid: walls of text, screenshots of tables.
Example: `learn-topic` (Learn a topic).

### BP-10 Save deliberately

Why: data lives only in the user's JSON file.
Do: Apply to commit a draft, Undo to step back, export JSON regularly, Word/Markdown to share; recovery is opt-in.
Avoid: relying on the browser tab as storage.
Example: `howto`.

### BP-11 Templates use placeholders

Why: placeholders show what to fill.
Do: write `[...]` placeholders in blanks; search `[` to find unfilled notes; delete the guide note when done.
Avoid: leaving placeholder text in a finished project.
Examples: the four `*-blank` entries.

## Starting from a template

The gallery shows 11 examples: the `howto` map, four scenarios each followed by its blank (`learn-topic`, `project-plan`, `notes-journal`, `system-architecture`), and the `group-atlas` and `timeline-atlas` feature tours. A scenario is a filled-in project to read and imitate; a blank has the same structure with `[...]` placeholders and no schedules. To use a blank, open it, search `[` to list unfilled notes, replace each placeholder, then delete the "Cách điền mẫu" guide note. Scenarios carry a "Thử nhanh" guide note with steps to try.

## Authoring examples

- Use `scripts/example-kit.mjs` (note, relation, group, project, writeProject, SVG preview helpers). Do not refactor the older atlas generators.
- One generator per example family: `generate-howto-map.mjs`, `generate-learn-topic.mjs`, `generate-project-plan.mjs`, `generate-notes-journal.mjs`, `generate-system-architecture.mjs`. Each writes the project JSON and its preview SVG and has a `tests/<name>-example-core.test.mjs`.
- Pipeline: run the generator, then `node scripts/refresh-example-documents.mjs`, and run the refresh twice. The second run must change nothing.
- Blanks (ids ending `-blank`) get no "Detail components" sample; `refresh-example-documents.mjs` skips them via `BLANK_SUFFIX`.
- Each example owns an id prefix (`ht-`, `lt-`/`ltb-`, `pp-`/`ppb-`, `nj-`/`njb-`, `sa-`/`sab-`); ids never collide across examples.
- Retired examples stay in `assets/data/template-catalog.json` with `"hidden": true` and their JSON files kept. Tests reach them with `/?examples=all`; there is no UI control for it.
- Never run `scripts/refresh-template-library.mjs` or `scripts/generate-showcase.mjs`: they are Markdown-era and would drop HTML documents.

## Restructuring an existing project with ChatGPT

The "?" menu has two copy actions. Each copies a ready prompt; paste it into ChatGPT together with
the exported project JSON, then import the returned JSON (the import is validated before it
replaces the project).

- **Restructure with best practices** (`docs/project-restructure-prompt.md`): the cleanest
  structure for an older file; a Timeline is used only when the data has real dates.
- **Restructure with a Timeline** (`docs/project-timeline-prompt.md`): always enables the
  Timeline, organises notes into 2–5 outermost phase groups (one chip each) and never invents
  dates; undated notes stay under Unscheduled.

Both prompts keep every id and note content and ask for JSON only. Edit the sources in `docs/`
and run `npm run sync:prompt` to publish them under `assets/data/`.
