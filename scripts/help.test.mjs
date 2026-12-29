import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// Match inspect_documentation's complete-page budget. Mintlify pads each
// Markdown table column to its widest cell when returning a page to Ari.
const pageBudget = 128 * 1024;
function estimatedBytes(source) {
  let bytes = Buffer.byteLength(source);
  for (const [table] of source.matchAll(/(?:^\|.*\|[ \t]*$\n){3,}/gm)) {
    const rows = table
      .trim()
      .split("\n")
      .map((line) =>
        line
          .split(/(?<!\\)\|/)
          .slice(1, -1)
          .map((cell) => Buffer.byteLength(cell.trim())),
      );
    for (let column = 0; column < rows[0].length; column++) {
      const widths = rows.map((row) => row[column] ?? 0);
      bytes +=
        Math.max(...widths) * widths.length - widths.reduce((a, b) => a + b);
    }
  }
  return bytes;
}

const config = JSON.parse(await readFile("docs.json", "utf8"));
const pages = config.navigation.anchors.flatMap((section) =>
  section.groups.flatMap((group) => group.pages),
);
const live = process.env.CHECK_LIVE_SEARCH === "1";
const preview = process.env.DOCS_PREVIEW;
async function fetchText(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  assert.ok(response.ok, url + " returned " + response.status);
  const text = await response.text();
  assert.ok(
    text.trim() && !/^\s*<(?:html|!doctype)/i.test(text),
    "Expected Markdown at " + url,
  );
  return text;
}

test("Each help table has one header and at least one data row", async () => {
  for (const page of pages) {
    const source = await readFile(page + ".mdx", "utf8");
    const prose = source.replace(/^ *```.*?^ *``` *$/gms, "");
    for (const [table] of prose.matchAll(/(?:^ *\|.*\| *$(?:\n|$))+/gm)) {
      const rows = table.trimEnd().split("\n");
      const separators = rows.filter((row) =>
        /^ *(?:\| *:?-+:? *)+\| *$/.test(row),
      );
      assert.ok(
        rows.length >= 3 &&
          separators.length === 1 &&
          separators[0] === rows[1],
        page + " has a broken table near " + rows[0],
      );
    }
  }
});

test("Public help omits technical limits and fits a complete read", async () => {
  const failures = [];
  for (const page of pages) {
    const source = await readFile(page + ".mdx", "utf8");
    if (
      page === "reference/limits" ||
      /\/reference\/limits\b|\b\d+\s*(?:[KMGT]i?B|bytes|tokens)\b|\b(?:worker memory|retry schedule)\b/i.test(
        source,
      )
    ) {
      failures.push(page + " describes a technical limit");
    }
    if (/^searchable: false$/m.test(source.split("---")[1])) continue;
    const text = preview
      ? await fetchText(new URL("/" + page + ".md", preview))
      : source;
    if (preview) assert.match(text, /^# .+/m, page);
    const size = estimatedBytes(text);
    if (size > pageBudget)
      failures.push(page + " could need " + size + " bytes");
  }
  assert.deepEqual(failures, []);
});

const questions = [
  [
    "How do I copy a table from Ari’s answer into an email so it stays a table?",
    "reference/chat",
    /Copy answer.*finished response/i,
    /email.*rich text.*tables keep their formatting/i,
    /plain text get the answer as Markdown/i,
  ],
  [
    "How do I leave a comment on a table cell?",
    "reference/glossary",
    /right-click.*Comment/i,
    /triangle.*read or reply/i,
    /formula comment.*no triangle/i,
  ],
  [
    "How do I cancel a guest invitation?",
    "guides/invite-teammates",
    /ask Ari in cfo\.ai/i,
    /cancel the invitation/i,
    /already accepted/i,
  ],
  [
    "Do I have to pay for an extra seat?",
    "concepts/plans-and-usage",
    /costs nothing extra/i,
    /pay per workspace/i,
  ],
  [
    "Can I edit a Snapshot?",
    "concepts/scenarios",
    /changes the Snapshot itself/i,
    /duplicate scenario/i,
  ],
  [
    "Will an edit in a Scenario change Main?",
    "concepts/scenarios",
    /stay in the Scenario until you merge/i,
    /still edits Main/i,
  ],
  [
    "How do I move a table to another Page?",
    "guides/create-pages-and-blocks",
    /six-dot handle/i,
    /move to page/i,
    /keeps its settings/i,
  ],
  [
    "Why didn't my changes in Google Sheets update the forecast?",
    "guides/connect-a-google-sheet",
    /connection manager/i,
    /ask Ari to keep the Model updated/i,
  ],
  [
    "How do I avoid counting a new hire twice?",
    "guides/build-a-headcount-plan",
    /reduce the planned headcount/i,
    /roster/i,
  ],
  [
    "Why is my variance negative when actual revenue beat plan?",
    "guides/compare-scenarios",
    /current − compared/i,
    /compared − current/i,
    /baseline/i,
  ],
  [
    "How do I get a correction to an older month into my report?",
    "guides/refresh-data",
    /older month/i,
    /full history/i,
  ],
  [
    "Why does my cash forecast start at zero after I close a month?",
    "guides/forecast-cash",
    /closing balance/i,
    /Actuals formula/i,
  ],
  [
    "Can board members see data behind a chart on a Page I share?",
    "guides/share-a-page",
    /rows the chart never draws/i,
    /narrow the data/i,
  ],
  [
    "Why can I only download values in Excel?",
    "guides/download-a-spreadsheet",
    /independent access/i,
    /values only/i,
  ],
  [
    "How do I stop Ari from moving me to another Page?",
    "concepts/working-with-ari",
    /stop following/i,
    /follow Ari by default/i,
  ],
  [
    "Do API and MCP connections count toward my plan limit?",
    "concepts/plans-and-usage",
    /MCP servers/i,
    /take none|no slot/i,
  ],
  [
    "Do I need to enter my API key again when changing the base URL?",
    "guides/give-ari-another-service",
    /replacement API key/i,
    /blank/i,
  ],
  [
    "What happens to approvals when I change a connected API address?",
    "guides/give-ari-another-service",
    /clears saved/i,
    /always allow/i,
  ],
  [
    "How do I sort rows by a column's values?",
    "guides/filter-and-sort-a-table",
    /right-click the header/i,
    /sort ascending/i,
  ],
  [
    "Why does my margin add up?",
    "concepts/totals-and-rollups",
    /total profit/i,
    /total revenue/i,
  ],
  [
    "How do I turn off a link I shared with investors?",
    "guides/share-a-page",
    /turn off external link/i,
    /also remove access/i,
  ],
];

for (const [question, page, ...evidence] of questions) {
  test(question, async () => {
    assert.ok(pages.includes(page), page + " is missing from navigation");
    const source = await readFile(page + ".mdx", "utf8");
    assert.doesNotMatch(source, /^searchable: false$/m);
    const content = preview
      ? await fetchText(new URL("/" + page + ".md", preview))
      : source;
    const passages = content.split(/^#{2,} /m);
    const answers = (text) => evidence.every((pattern) => pattern.test(text));
    assert.ok(
      passages.some(answers),
      "Missing a self-contained answer in " + page,
    );
    if (!live) return;
    const url = new URL(
      "/.well-known/search",
      preview ?? "https://docs.cfo.ai",
    );
    url.searchParams.set("q", question);
    const results = await fetchText(url);
    const hits = results.split(/^Source: /m).slice(1);
    assert.ok(hits.length, "Search returned no excerpts");
    const rank = hits.findIndex((hit) =>
      answers(
        hit
          .replace(/^.*\nPath: .*\nScore: .*\n/, "")
          .replace(/\n## [^\n]+\n+$/, ""),
      ),
    );
    assert.ok(
      rank >= 0,
      "No search excerpt answered this question. Check " + page,
    );
    console.log("Answer at position", rank + 1, hits[rank].split("\n")[0]);
  });
}
