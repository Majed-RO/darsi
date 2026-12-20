# Sample content

A small demo content root, written only to run, test and show the app. It is not curriculum content, and its units were chosen for the demo, not to cover a grade. The second unit is a draft, which production builds leave out: it only shows how negative numbers, subtraction and absolute values are drawn, for previews and the end-to-end tests.

The app reads the content root that `CONTENT_DIR` names, and this one when it isn't set. Its layout and rules are in [ADR 007](../docs/adr/007-content-as-files.md); `pnpm content:build` checks it and prints every problem it finds.

It's under its own license, not the repository's: see [LICENSE.md](LICENSE.md).
