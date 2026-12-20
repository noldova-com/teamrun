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
    for (const file of [UpdateDataCheck.CONTENTS_FILE, UpdateDataCheck.DATABASE_FILE]) {
      await mkdir(path.dirname(path.join(root, UpdateDataCheck.FOLDER, version, file)), { recursive: true });
      await writeFile(path.join(root, UpdateDataCheck.FOLDER, version, file), "{}");
    }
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

  it("passes with the fixed releases' data and the data of the release before the newest, without the newest's own", async () => {
    for (const version of ["0.0.1", "0.0.10", "0.0.20", "0.0.32"])
      await addAsync(version);

    assert.equal(await runAsync(), true);
    assert.equal(text, "The data of 0.0.1, 0.0.10, 0.0.20, 0.0.32 is there for the update test.\n");
  });

  it("fails without any one of them, naming the release, the reason and the command", async () => {
    const required = ["0.0.1", "0.0.10", "0.0.20", "0.0.32"];
    for (const version of [...required, "0.0.31", "0.0.33"])
      await addAsync(version);
    for (const missing of required) {
      text = "";
      await rm(path.join(root, UpdateDataCheck.FOLDER, missing, UpdateDataCheck.DATABASE_FILE));

      assert.equal(await runAsync(), false);
      const lines = text.trimEnd().split("\n");
      assert.equal(lines.length, 2);
      assert.ok(lines[0]?.startsWith(`${UpdateDataCheck.FOLDER}/${missing}/${UpdateDataCheck.DATABASE_FILE} can't be read: `), text);
      assert.ok(lines[1]?.startsWith(`The update test needs the data ${missing} saved, ${missing === "0.0.32" ? "as the release before 0.0.33"
        : "as one of its fixed releases"}: run "npm run update-data -- ${missing}"`), text);
      await addAsync(missing);
    }
  });

  it("names the contents too when the whole folder is missing", async () => {
    for (const version of ["0.0.1", "0.0.20", "0.0.32"])
      await addAsync(version);

    assert.equal(await runAsync(), false);
    assert.match(text, /0\.0\.10\/contents\.json can't be read/u);
    assert.match(text, /0\.0\.10\/modules\/teamrun\/teamrun\.sqlite\.gz can't be read/u);
  });

  it("asks for the fixed releases alone while there is one release", async () => {
    await writeFile(path.join(root, "CHANGELOG.md"), "# Changelog\n\n## Unreleased\n\n## 0.0.1\n");
    for (const version of UpdateDataCheck.FIXED_RELEASES)
      await addAsync(version);

    assert.equal(await runAsync(), true);
    assert.equal(text, "The data of 0.0.1, 0.0.10, 0.0.20 is there for the update test.\n");
  });
});
