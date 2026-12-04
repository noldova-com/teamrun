/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";

import "@noldova/context.core";

import { JsonFields } from "../../../../../scripts/totals/json-fields.ts";
import { BrandFileMissingException } from "../brand-file-missing.exception.ts";
import { DocsBrand } from "../docs-brand.ts";

const SITE: string = path.resolve(import.meta.dirname, "../../..");

class DocsBrandFixture {
  private static readonly BRAND: readonly string[] = ["node_modules", "@noldova", "brand"];
  private static readonly UNSHOWN: string = "icons/teamrun-512.png";

  public readonly root: string;

  public constructor(root: string) {
    this.root = root;
  }

  public static async createAsync(): Promise<DocsBrandFixture> {
    return new DocsBrandFixture(await mkdtemp(path.join(tmpdir(), "docs-brand-")));
  }

  public static brandFolder(root: string): string {
    return path.join(root, ...DocsBrand.FOLDER.split("/"));
  }

  public async rootWithAsync(name: string, files: readonly string[]): Promise<string> {
    const root = path.join(this.root, name);
    for (const file of [...files, DocsBrandFixture.UNSHOWN]) {
      const target = path.join(root, ...DocsBrandFixture.BRAND, ...file.split("/"));
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, file);
    }
    return root;
  }

  public async removeAsync(): Promise<void> {
    await rm(this.root, { recursive: true, force: true });
  }
}

describe("DocsBrand", () => {
  let fixture = new DocsBrandFixture(String.empty);

  before(async () => {
    fixture = await DocsBrandFixture.createAsync();
  });

  after(async () => {
    await fixture.removeAsync();
  });

  it("copies the docs site's icons and wordmark from the installed brand package into its brand folder, and nothing else", async () => {
    const root = await fixture.rootWithAsync("copies", DocsBrand.FILES);

    await new DocsBrand(root).copyAsync();

    const target = DocsBrandFixture.brandFolder(root);
    assert.deepEqual((await readdir(target)).sort(), ["teamrun-180.png", "teamrun-favicon.ico", "teamrun-glyph-on-dark.svg", "teamrun-glyph-on-light.svg",
      "teamrun-wordmark-on-light.svg", "teamrun.svg"]);
    assert.deepEqual(await Promise.all(DocsBrand.FILES.map(t => readFile(path.join(target, path.posix.basename(t)), "utf8"))), DocsBrand.FILES);
  });

  it("replaces what an earlier copy left", async () => {
    const root = await fixture.rootWithAsync("replaces", DocsBrand.FILES);
    await mkdir(DocsBrandFixture.brandFolder(root), { recursive: true });
    await writeFile(path.join(DocsBrandFixture.brandFolder(root), "teamrun-mark.png"), "old");

    await new DocsBrand(root).copyAsync();

    assert.equal(existsSync(path.join(DocsBrandFixture.brandFolder(root), "teamrun-mark.png")), false);
  });

  it("refuses, naming the file, when the installed brand package lacks one, and leaves the earlier copy", async () => {
    const root = await fixture.rootWithAsync("refuses", DocsBrand.FILES.filter(t => t !== "icons/teamrun-glyph-on-dark.svg"));
    await mkdir(DocsBrandFixture.brandFolder(root), { recursive: true });
    await writeFile(path.join(DocsBrandFixture.brandFolder(root), "teamrun.svg"), "earlier");

    await assert.rejects(new DocsBrand(root).copyAsync(), (error: unknown) =>
      error instanceof BrandFileMissingException &&
        error.message === "The installed @noldova/brand has no icons/teamrun-glyph-on-dark.svg, which the docs site shows; pin a version that has it and run npm ci.");
    assert.deepEqual(await readdir(DocsBrandFixture.brandFolder(root)), ["teamrun.svg"]);
  });

  it("copies into the folder angular.json serves as brand/", async () => {
    const assets = JsonFields.parse(await readFile(path.join(SITE, "angular.json"), "utf8"), "angular.json")
      .object("projects")
      .object("docs")
      .object("architect")
      .object("build")
      .object("options")
      .objects("assets");

    assert.deepEqual(assets.filter(t => t.has("output") && t.text("output") === "brand").map(t => `${path.resolve(SITE, t.text("input"))} ${t.text("glob")}`),
      [`${path.resolve(SITE, "../..", DocsBrand.FOLDER)} **/*`]);
  });
});
