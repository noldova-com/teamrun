/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Writable } from "node:stream";
import { afterEach, beforeEach, describe, it } from "node:test";

import { UpdateDataCheck } from "../update-data-check.ts";

describe("UpdateDataCheck", () => {
  let root: string;
  let text: string;
  let check: UpdateDataCheck;

  const addAsync = async (version: string): Promise<void> => {
    await mkdir(path.join(root, UpdateDataCheck.FOLDER, version), { recursive: true });
    await writeFile(path.join(root, UpdateDataCheck.FOLDER, version, UpdateDataCheck.CONTENTS_FILE), "{}");
  };

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "update-data-check-"));
    text = "";
    check = new UpdateDataCheck(root);
    await writeFile(path.join(root, "CHANGELOG.md"), "# Changelog\n\n## Unreleased\n\n## 0.0.33\n\n### Fixed\n\n## 0.0.32\n\n## 0.0.31\n");
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  const runAsync = async (): Promise<boolean> =>
    await check.runAsync(new Writable({ write: (chunk, _encoding, done): void => { text += String(chunk); done(); } }));

  it("passes with the data of the release before the newest, without the newest's own", async () => {
    await addAsync("0.0.32");

    assert.equal(await runAsync(), true);
    assert.equal(text, "The data of 0.0.32, the release before 0.0.33, is there for the update test.\n");
  });

  it("fails without it, naming the release and the command", async () => {
    await addAsync("0.0.31");
    await addAsync("0.0.33");

    assert.equal(await runAsync(), false);
    assert.match(text, /^src\/noldova\.teamrun\.runtime\/tests\/data\/updates\/0\.0\.32\/contents\.json can't be read/u);
    assert.match(text, /CHANGELOG\.md names 0\.0\.33.*npm run update-data -- <released commit of 0\.0\.32>/u);
  });

  it("asks for nothing while there is one release", async () => {
    await writeFile(path.join(root, "CHANGELOG.md"), "# Changelog\n\n## Unreleased\n\n## 0.0.1\n");

    assert.equal(await runAsync(), true);
    assert.match(text, /names no release before the newest one/u);
  });
});
