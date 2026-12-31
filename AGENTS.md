<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# GitHub Issue & PR Workflow

All code, documentation, or test changes pushed to `ramesh-builds/octopus-energy-dashboard` must follow standard GitHub Issue → Branch → PR best practices. Never push changes directly to `main`.

1. **Create a tracking Issue first:** Raise a GitHub Issue describing the change and apply the appropriate label:
   - `enhancement` — improvements or UX polish to existing features
   - `feature` (or `enhancement` if `feature` label is not present; create the `feature` label once if needed) — new capabilities
   - `bug` — defects or regressions
2. **Work on a dedicated branch:** Create a descriptive branch from `main` referencing the issue number (e.g. `feat/12-short-slug`, `fix/14-short-slug`, or `enhance/15-short-slug`).
3. **Commit with GitHub identity & verification:** Ensure commits use `ramesh-builds <372260227+ramesh-builds@users.noreply.github.com>`, and verify `npm run lint`, `npm run build`, and `python3 -m unittest discover -s tests -v` pass before opening the PR.
4. **Open a Pull Request linked to the Issue:** Create a PR targeting `main` with a concise summary, test results, and `Closes #<issue-number>` in the PR body.
5. **Merge & clean up:** Merge the PR cleanly into `main` (squash or merge commit), delete the merged feature branch, and confirm the linked Issue is closed.
