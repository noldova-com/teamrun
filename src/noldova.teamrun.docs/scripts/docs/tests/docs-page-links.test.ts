/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";

import { DocsPageGenerator } from "../docs-page-generator.ts";

class DocsPagesFixture {
  private static readonly PAGES_FOLDER: string = "src/noldova.teamrun.docs/src/pages";
  private static readonly PAGES_FILE: string = path.join(DocsPageGenerator.GENERATED_FOLDER, "pages.ts");

  public readonly root: string;

  private constructor(root: string) {
    this.root = root;
  }

  public static async createAsync(): Promise<DocsPagesFixture> {
    const root = await mkdtemp(path.join(tmpdir(), "docs-pages-"));
    await mkdir(path.join(root, DocsPagesFixture.PAGES_FOLDER), { recursive: true });
    return new DocsPagesFixture(root);
  }

  public async writePageAsync(name: string, text: string): Promise<void> {
    await writeFile(path.join(this.root, DocsPagesFixture.PAGES_FOLDER, `${name}.md`), `# Title\n\n${text}\n`);
  }

  public async linksAsync(): Promise<readonly string[]> {
    await new DocsPageGenerator(this.root).writePagesAsync();
    const module = await readFile(path.join(this.root, DocsPagesFixture.PAGES_FILE), "utf8");
    return [...module.matchAll(/\]\(([^)]*)\)/gu)].map(t => String(t[1]));
  }

  public async removeAsync(): Promise<void> {
    await rm(this.root, { recursive: true, force: true });
  }
}

describe("The links on the docs site's pages", () => {
  const fixtures: DocsPagesFixture[] = [];

  afterEach(async () => {
    for (const fixture of fixtures.splice(0))
      await fixture.removeAsync();
  });

  it("lead to a section of the same page at that page's address, on the home page too", async () => {
    const fixture = await DocsPagesFixture.createAsync();
    fixtures.push(fixture);
    await fixture.writePageAsync("home", "[Start](#start)");
    await fixture.writePageAsync("messages", "[Urgent](#urgent-messages)");

    assert.deepEqual(await fixture.linksAsync(), ["https://teamrun.noldova.dev/#start", "https://teamrun.noldova.dev/messages#urgent-messages"]);
  });

  it("lead to another page, or a section of it, at that page's address, and leave any other address as it is", async () => {
    const fixture = await DocsPagesFixture.createAsync();
    fixtures.push(fixture);
    await fixture.writePageAsync("messages", "[Home](home.md) [Window](window.md) [Tabs](window.md#tabs) [Elsewhere](https://example.com/a#b)");

    assert.deepEqual(await fixture.linksAsync(),
      ["https://teamrun.noldova.dev/", "https://teamrun.noldova.dev/window", "https://teamrun.noldova.dev/window#tabs", "https://example.com/a#b"]);
  });
});
