# In-progress specs

`.notes/*.spec.md` holds design specs that are still being drafted or under
discussion (`status: draft` / `proposed`). Every spec needs a companion GitHub
issue — the `issue:` frontmatter field references it.

Once the design is settled, the spec **moves to
`docs/wiki/specifications/`**:

- `accepted` — living reference docs (process, architecture, documentation)
  whose decisions are in force.
- `archived` / `superseded` — the work shipped, or the exploration was dropped
  or replaced.

`holocron probe specs check` validates frontmatter in both directories.

Plain notes that are not specs (a brief, a triage, a baseline snapshot) have no
`.spec.md` suffix and no frontmatter. They are history or reference, not
decisions: when one is still true it belongs in `docs/wiki/`, and when it is
not, say so at the top of the file (as `security-github-baseline.md` does).

The product spec is [`docs/wiki/apps.md`](../docs/wiki/apps.md), not a note.
