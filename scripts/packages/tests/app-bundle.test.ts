/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";

import { TemporaryFolder } from "../../processes/temporary-folder.ts";
import { AppBundle } from "../app-bundle.ts";
import { PackageException } from "../package.exception.ts";

class WatchedFolders extends TemporaryFolder {
  public readonly made: string[] = [];

  public override async createAsync(platform: string, prefix: string): Promise<string> {
    const folder = await super.createAsync(platform, prefix);
    this.made.push(folder);
    return folder;
  }
}

describe("AppBundle", () => {
  const folders = new TemporaryFolder();
  let root: string;
  let watched: WatchedFolders;
  let browser: string;

  beforeEach(async () => {
    root = await folders.createAsync(process.platform, "teamrun-app-bundle-test-");
    watched = new WatchedFolders();
    browser = path.join(root, "node_modules", "@noldova", "browser");
    await mkdir(path.join(browser, "src", "services"), { recursive: true });
    await writeFile(path.join(browser, "index.js"), "whole");
    await writeFile(path.join(browser, "src", "services", "filter-store.js"), "store");
  });

  afterEach(() => folders.removeAsync(root));

  const bundleAsync = async (): Promise<number> => {
    await rm(path.join(browser, "src"), { recursive: true });
    await writeFile(path.join(browser, "index.js"), "bundled");
    return 0;
  };

  it("puts back the Browser package's own files that the bundling took away, beside the bundled ones", async () => {
    assert.equal(await new AppBundle(root, watched).runAsync(bundleAsync), 0);

    assert.equal(await readFile(path.join(browser, "index.js"), "utf8"), "bundled");
    assert.equal(await readFile(path.join(browser, "src", "services", "filter-store.js"), "utf8"), "store");
    assert.deepEqual(watched.made.map(t => existsSync(t)), [false]);
  });

  it("gives a failed bundling's exit code and puts nothing back", async () => {
    const failing = async (): Promise<number> => {
      await bundleAsync();
      return 3;
    };

    assert.equal(await new AppBundle(root, watched).runAsync(failing), 3);

    assert.equal(existsSync(path.join(browser, "src")), false);
    assert.deepEqual(watched.made.map(t => existsSync(t)), [false]);
  });

  it("removes its copy when the bundling can't start", async () => {
    await assert.rejects(new AppBundle(root, watched).runAsync(() => Promise.reject(new Error("no npm"))), /^Error: no npm$/u);

    assert.deepEqual(watched.made.map(t => existsSync(t)), [false]);
  });

  it("forgets an earlier bundling, whose file the app's folder keeps through a new install, and does nothing where there was none", async () => {
    const stacks = path.join(root, "source-stacks.mjs");
    await writeFile(stacks, "stacks");

    await new AppBundle(root, watched).forgetAsync();
    assert.equal(existsSync(stacks), false);
    await new AppBundle(root, watched).forgetAsync();

    assert.equal(await readFile(path.join(browser, "index.js"), "utf8"), "whole");
  });

  it("refuses an app that isn't installed before it bundles anything", async () => {
    let bundled = 0;
    await rm(browser, { recursive: true });

    await assert.rejects(new AppBundle(root, watched).runAsync(() => Promise.resolve(bundled++)), error => {
      assert.ok(error instanceof PackageException);
      assert.match(error.message, /is missing; run npm run install:app and npm run build:app before npm run bundle:app\.$/u);
      return true;
    });

    assert.deepEqual([bundled, watched.made], [0, []]);
  });
});
