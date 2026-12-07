import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

import { checkRepository } from "./check-docs.mjs";

const VALID_LOGO = '<svg width="119" height="34"><path fill="black"/></svg>';

async function writeFixture(files) {
  const root = await mkdtemp(join(tmpdir(), "cfoai-docs-check-"));
  for (const [name, contents] of Object.entries(files)) {
    const path = join(root, name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, contents);
  }
  return root;
}

function baseFixture() {
  return {
    "docs.json": JSON.stringify({
      navigation: { pages: ["index"] },
      favicon: {
        light: "/favicon.png",
        dark: "/favicon-dark.png"
      },
      logo: {
        light: "/logo/cfo-ai-logo.svg",
        dark: "/logo/cfo-ai-logo-dark.svg"
      }
    }),
    "index.mdx": [
      "---",
      'title: "cfo.ai documentation"',
      'description: "Customer documentation for cfo.ai."',
      "---",
      "",
      "A verified cfo.ai page.",
      "",
      "![Example](/images/example.png)"
    ].join("\n"),
    "favicon.png": "",
    "favicon-dark.png": "",
    "images/example.png": "",
    "logo/cfo-ai-logo.svg": VALID_LOGO,
    "logo/cfo-ai-logo-dark.svg": VALID_LOGO.replaceAll(
      'fill="black"',
      'fill="white"'
    )
  };
}

test("accepts a valid repository when supplied the fixture logo checksum", async () => {
  const root = await writeFixture(baseFixture());
  try {
    const result = await checkRepository(root, {
      expectedLogoSha256: null
    });
    assert.deepEqual(result.findings, []);
    assert.equal(result.ok, true);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("accepts cash runway as ordinary financial language", async () => {
  const fixture = baseFixture();
  fixture["index.mdx"] = [
    "---",
    'title: "Cash planning"',
    'description: "Forecast cash runway from a financial model."',
    "---",
    "",
    "Compare hiring plans while keeping at least 12 months of cash runway."
  ].join("\n");
  const root = await writeFixture(fixture);
  try {
    const result = await checkRepository(root, {
      expectedLogoSha256: null
    });
    assert.deepEqual(result.findings, []);
    assert.equal(result.ok, true);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("allows the older app's own terms only in the Runway migration guide", async () => {
  const fixture = baseFixture();
  const guide = "guides/move-from-older-runway";
  const config = JSON.parse(fixture["docs.json"]);
  config.navigation.pages.push(guide);
  fixture["docs.json"] = JSON.stringify(config);
  fixture[`${guide}.mdx`] =
    '---\ntitle: "Move from the older Runway app"\ndescription: "Guide."\n---\nRead your drivers from Runway v2.';
  fixture["index.mdx"] += "\n\nRead your drivers from Runway v2.";
  const root = await writeFixture(fixture);
  try {
    const { findings } = await checkRepository(root, { expectedLogoSha256: null });
    assert.deepEqual(
      findings.map(({ code, file }) => ({ code, file })),
      [{ code: "legacy-terminology", file: "index.mdx" }]
    );
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("accepts escaped dollar signs and dollar signs in backtick and tilde code", async () => {
  const fixture = baseFixture();
  fixture["index.mdx"] = [
    "---",
    'title: "Usage"',
    'description: "Buy extra AI usage."',
    "---",
    "",
    "A purchase is \\$5 to \\$10,000, and one cost is $5.",
    "Write `price$ * units$` in a formula.",
    "```text",
    "$5 to $10,000",
    "```",
    "~~~markdown",
    "```text",
    "$5 to $10,000",
    "```",
    "$5 to $10,000",
    "~~~",
    "````markdown",
    "```",
    "$5 to $10,000",
    "```",
    "$5 to $10,000",
    "````"
  ].join("\n");
  const root = await writeFixture(fixture);
  try {
    const result = await checkRepository(root, {
      expectedLogoSha256: null
    });
    assert.deepEqual(result.findings, []);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("accepts sections whose pages sit in their page-type folders", async () => {
  const fixture = baseFixture();
  fixture["docs.json"] = JSON.stringify({
    navigation: {
      anchors: [
        {
          anchor: "Get started",
          groups: [{ group: "Start", pages: ["index", "tutorials/lesson"] }]
        },
        {
          anchor: "How-to guides",
          groups: [{ group: "Data", pages: ["guides/connect"] }]
        }
      ]
    }
  });
  const page = (title) =>
    `---\ntitle: "${title}"\ndescription: "A page."\n---\nBody.`;
  fixture["tutorials/lesson.mdx"] = page("Lesson");
  fixture["guides/connect.mdx"] = page("Connect");
  const root = await writeFixture(fixture);
  try {
    const result = await checkRepository(root, {
      expectedLogoSha256: null
    });
    assert.deepEqual(result.findings, []);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("reports a missing configured favicon", async () => {
  const fixture = baseFixture();
  fixture["docs.json"] = JSON.stringify({
    navigation: { pages: ["index"] },
    favicon: {
      light: "/missing-favicon.png",
      dark: "/favicon-dark.png"
    },
    logo: {
      light: "/logo/cfo-ai-logo.svg",
      dark: "/logo/cfo-ai-logo-dark.svg"
    }
  });
  const root = await writeFixture(fixture);
  try {
    const result = await checkRepository(root, {
      expectedLogoSha256: null
    });
    assert.ok(
      result.findings.some(
        (item) =>
          item.code === "missing-asset" &&
          item.message === "Missing configured asset /missing-favicon.png."
      ),
      `Expected missing configured favicon, received ${JSON.stringify(result.findings)}`
    );
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("uses changed configured logo paths for dark-logo validation", async () => {
  const fixture = baseFixture();
  fixture["docs.json"] = JSON.stringify({
    navigation: { pages: ["index"] },
    favicon: {
      light: "/favicon.png",
      dark: "/favicon-dark.png"
    },
    logo: {
      light: "/logo/rebranded.svg",
      dark: "/logo/rebranded-dark.svg"
    }
  });
  fixture["logo/rebranded.svg"] = VALID_LOGO;
  fixture["logo/rebranded-dark.svg"] = '<svg><path fill="red"/></svg>';
  const root = await writeFixture(fixture);
  try {
    const result = await checkRepository(root, {
      expectedLogoSha256: null
    });
    assert.ok(
      result.findings.some(
        (item) =>
          item.code === "dark-logo-drift" &&
          item.file === "logo/rebranded-dark.svg"
      ),
      `Expected dark logo drift at the configured path, received ${JSON.stringify(result.findings)}`
    );
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

const failureCases = [
  ["invalid-docs-json", () => ({ "docs.json": "{" })],
  [
    "missing-nav-page",
    () => ({
      "docs.json": JSON.stringify({ navigation: { pages: ["missing"] } })
    })
  ],
  [
    "missing-title",
    () => ({
      "index.mdx": '---\ndescription: "Description."\n---\nBody.'
    })
  ],
  [
    "missing-description",
    () => ({
      "index.mdx": '---\ntitle: "Title"\n---\nBody.'
    })
  ],
  [
    "missing-asset",
    () => ({
      "index.mdx":
        '---\ntitle: "Title"\ndescription: "Description."\n---\n![Missing](/images/missing.png)'
    })
  ],
  [
    "forbidden-link",
    () => ({
      "index.mdx":
        '---\ntitle: "Title"\ndescription: "Description."\n---\n[Private](https://notion.so/example)'
    })
  ],
  [
    "hidden-page",
    () => ({
      "index.mdx":
        '---\ntitle: "Title"\ndescription: "Description."\nhidden: true\n---\nBody.'
    })
  ],
  [
    "legacy-terminology",
    () => ({
      "index.mdx":
        '---\ntitle: "Title"\ndescription: "Description."\n---\nCreate a metric in Runway.'
    })
  ],
  [
    "logo-checksum",
    () => ({
      "logo/cfo-ai-logo.svg": "<svg/>"
    }),
    { expectedLogoSha256: "expected-checksum" }
  ],
  [
    "dark-logo-drift",
    () => ({
      "logo/cfo-ai-logo-dark.svg": '<svg><path fill="red"/></svg>'
    })
  ],
  [
    "page-type-folder",
    () => ({
      "docs.json": JSON.stringify({
        navigation: {
          anchors: [{ anchor: "How-to guides", groups: [{ group: "G", pages: ["index"] }] }]
        }
      })
    })
  ],
  [
    "unknown-section",
    () => ({
      "docs.json": JSON.stringify({
        navigation: {
          anchors: [{ anchor: "Misc", groups: [{ group: "G", pages: ["index"] }] }]
        }
      })
    })
  ],
  [
    "orphan-page",
    () => ({
      "guides/unlisted.mdx":
        '---\ntitle: "Title"\ndescription: "Description."\n---\nBody.'
    })
  ],
  [
    "unescaped-dollar",
    () => ({
      "index.mdx":
        '---\ntitle: "Title"\ndescription: "Description."\n---\nA purchase is $5 to $10,000.'
    })
  ],
  [
    "unescaped-dollar",
    () => ({
      "index.mdx":
        '---\ntitle: "Title"\ndescription: "From $5 to $10,000."\n---\nBody.'
    })
  ],
  [
    "unescaped-dollar",
    () => ({
      "index.mdx":
        '---\ntitle: "Title"\ndescription: "Description."\n---\n~~~text\n$5\n~~~\nA purchase is $5 to $10,000.'
    })
  ]
];

for (const [code, mutation, caseOptions = {}] of failureCases) {
  test(`reports ${code}`, async () => {
    const root = await writeFixture({
      ...baseFixture(),
      ...mutation()
    });
    try {
      const result = await checkRepository(root, {
        expectedLogoSha256: null,
        ...caseOptions
      });
      assert.ok(
        result.findings.some((item) => item.code === code),
        `Expected ${code}, received ${JSON.stringify(result.findings)}`
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });
}
