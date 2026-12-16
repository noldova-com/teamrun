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
import { Writable } from "node:stream";
import { afterEach, beforeEach, describe, it } from "node:test";

import { DocsShotCheck } from "../docs-shot-check.ts";
import { CompareDocsShots } from "../../compare-docs-shots.ts";
import { ProcessRunner } from "../../processes/process-runner.ts";
import { Git } from "../../repository/git.ts";

describe("CompareDocsShots", () => {
  let root: string;
  let shots: string;
  let text: string;
  let compare: CompareDocsShots;

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "docs-shots-"));
    shots = path.join(root, DocsShotCheck.SCREENSHOTS);
    text = "";
    compare = new CompareDocsShots(root, new Writable({ write: (chunk, _encoding, done): void => { text += String(chunk); done(); } }));
    await mkdir(shots, { recursive: true });
    for (const name of ["changed", "gone", "same"])
      await writeFile(path.join(shots, `${name}.png`), Buffer.from([0x89, 0xff, name.length]));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("lists the pictures that differ from the committed ones, and shows old and new side by side", async () => {
    const git = new Git(root, new ProcessRunner());
    await git.readOutputAsync(["init", "--quiet"]);
    await git.readOutputAsync(["add", "."]);
    await git.readOutputAsync(["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", "commit", "--quiet", "-m", "Take"]);
    await writeFile(path.join(shots, "changed.png"), Buffer.from([0x89, 0xfe]));
    await writeFile(path.join(shots, "added.png"), Buffer.from([0x89]));
    await rm(path.join(shots, "gone.png"));

    assert.equal(await compare.runAsync([]), 0);
    const page = path.join(root, CompareDocsShots.FOLDER, "index.html");
    assert.deepEqual(text.split("\n"), ["added.png (new)", "changed.png", "gone.png (gone)",
      `3 of 4 pictures differ. Old and new side by side: ${path.relative(root, page)}`, ""]);
    assert.deepEqual([...(await readFile(page, "utf8")).matchAll(/<p>[^<]+|src="[^"]+/gu)].map(t => t[0]),
      ["<p>No old picture", "src=\"new/added.png", "src=\"old/changed.png", "src=\"new/changed.png", "src=\"old/gone.png", "<p>No new picture"]);
    assert.deepEqual(await readFile(path.join(path.dirname(page), "old", "changed.png")), Buffer.from([0x89, 0xff, 7]));
  });

  it("compares with the pictures of another run in a folder", async () => {
    const other = path.join(root, "other");
    await mkdir(other);
    for (const name of ["changed", "gone", "same"])
      await writeFile(path.join(other, `${name}.png`), Buffer.from([0x89, 0xff, name.length]));

    assert.equal(await compare.runAsync([other]), 0);
    assert.match(text, /^0 of 3 pictures differ\./u);
  });

  it("says how it is used when the folder is missing or more is given", async () => {
    assert.equal(await compare.runAsync([path.join(root, "missing")]), 2);
    assert.equal(await compare.runAsync([root, root]), 2);
    assert.equal(text.split("Usage: npm run docs:shots:compare").length, 3);
  });
});
