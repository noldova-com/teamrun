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

import { BrandFileMissingException } from "../brand-file-missing.exception.ts";
import { DocsBrand } from "../docs-brand.ts";

const SITE: string = path.resolve(import.meta.dirname, "../../..");
const BRAND: readonly string[] = ["node_modules", "@noldova", "brand"];

const field = (value: unknown, name: string): unknown => typeof value === "object" && !Object.isNull(value) ? Reflect.get(value, name) : undefined;

describe("DocsBrand", () => {
  let folder = "";

  before(async () => {
    folder = await mkdtemp(path.join(tmpdir(), "docs-brand-"));
  });

  after(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  const rootWith = async (name: string, files: readonly string[]): Promise<string> => {
    const root = path.join(folder, name);
    for (const file of [...files, "icons/teamrun-512.png"]) {
      const target = path.join(root, ...BRAND, ...file.split("/"));
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, file);
    }
    return root;
  };

  const brandFolder = (root: string): string => path.join(root, ...DocsBrand.FOLDER.split("/"));

  it("copies the docs site's icons and wordmark from the installed brand package into its brand folder, and nothing else", async () => {
    const root = await rootWith("copies", DocsBrand.FILES);

    await new DocsBrand(root).copyAsync();

    const target = brandFolder(root);
    assert.deepEqual((await readdir(target)).sort(), ["teamrun-180.png", "teamrun-favicon.ico", "teamrun-glyph-on-dark.svg", "teamrun-glyph-on-light.svg", "teamrun-wordmark-on-light.svg", "teamrun.svg"]);
    assert.deepEqual(await Promise.all(DocsBrand.FILES.map(t => readFile(path.join(target, path.posix.basename(t)), "utf8"))), DocsBrand.FILES);
  });

  it("replaces what an earlier copy left", async () => {
    const root = await rootWith("replaces", DocsBrand.FILES);
    await mkdir(brandFolder(root), { recursive: true });
    await writeFile(path.join(brandFolder(root), "teamrun-mark.png"), "old");

    await new DocsBrand(root).copyAsync();

    assert.equal(existsSync(path.join(brandFolder(root), "teamrun-mark.png")), false);
  });

  it("refuses, naming the file, when the installed brand package lacks one, and leaves the earlier copy", async () => {
    const root = await rootWith("refuses", DocsBrand.FILES.filter(t => t !== "icons/teamrun-glyph-on-dark.svg"));
    await mkdir(brandFolder(root), { recursive: true });
    await writeFile(path.join(brandFolder(root), "teamrun.svg"), "earlier");

    await assert.rejects(new DocsBrand(root).copyAsync(), (error: unknown) => error instanceof BrandFileMissingException
      && error.message === "The installed @noldova/brand has no icons/teamrun-glyph-on-dark.svg, which the docs site shows; pin a version that has it and run npm ci.");
    assert.deepEqual(await readdir(brandFolder(root)), ["teamrun.svg"]);
  });

  it("copies into the folder angular.json serves as brand/", async () => {
    const angular: unknown = JSON.parse(await readFile(path.join(SITE, "angular.json"), "utf8"));
    const assets = ["projects", "docs", "architect", "build", "options", "assets"].reduce<unknown>((value, name) => field(value, name), angular);
    assert.ok(Array.isArray(assets), "angular.json's build options hold no assets list.");
    const listed: readonly unknown[] = assets;

    assert.deepEqual(listed.filter(t => field(t, "output") === "brand").map(t => `${path.resolve(SITE, String(field(t, "input")))} ${String(field(t, "glob"))}`),
      [`${path.resolve(SITE, "../..", DocsBrand.FOLDER)} **/*`]);
  });
});
