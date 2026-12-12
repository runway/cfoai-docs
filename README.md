# cfo.ai Documentation

This repository contains the Mintlify source for the public cfo.ai customer documentation.

## Local preview

From the repository root, run:

```bash
npx mint dev
```

## Validation

Run the dependency-free repository checks:

```bash
node --test scripts/*.test.mjs
node scripts/check-docs.mjs
```

Check internal links with the current Mintlify CLI:

```bash
npx mint broken-links
```

## Writing and assets

Read `STYLE.md` before editing customer-facing content.

- Store screenshots under `images/` with stable, descriptive filenames.
- Reference local assets with root-absolute paths such as `/images/variables.png`.
- Keep the supplied files under `logo/` unchanged unless cfo.ai provides a new authoritative wordmark.

## Deployment

Mintlify deploys changes after this repository is connected through the Mintlify dashboard and GitHub App. Configure `main` as the production branch and enable pull-request previews. A Mintlify administrator must complete that one-time connection.

## Check whether readers can find an answer

The questions in `scripts/help.test.mjs` cover sharing, exports, permissions, forecasting and common support requests. Add a question in the reader's own words, the owning page and the facts a useful answer must include. Remove names, addresses and customer figures.

The pull request checks require those facts under one heading. They also estimate the size of each searchable page after Markdown table padding. This catches pages likely to exceed the full-page budget in [Ari's documentation reader](https://github.com/runway/cfoai/blob/latest/go/apisvc/agents/tools/latest/inspect_documentation_page.go). The estimate cannot prove that the published index will return the same text.

For a local build, run `npx mint dev --no-open` and use the URL it prints. For example, run `DOCS_PREVIEW=http://localhost:3000 node --test scripts/help.test.mjs`. This reads the preview's Markdown and checks the answers in the rendered text.

For a hosted Mintlify preview, set both `DOCS_PREVIEW` to the preview URL and `CHECK_LIVE_SEARCH=1` to check that preview’s search index and pages together.

After publication, the Published help search workflow runs weekly and on demand. Run it locally with `CHECK_LIVE_SEARCH=1 node --test scripts/help.test.mjs`. It checks the excerpts that public search actually returns. If an answer is missing, check whether the site has indexed the change, then review the question, heading and first paragraph together. The public index and Ari's index can differ.

To verify Ari, use `inspect_documentation` with `search.question` for each changed answer and `read.target` for the returned path. Check the answer in the excerpt and require `complete: true` for the full page. Record any unavailable result separately from preview checks.
