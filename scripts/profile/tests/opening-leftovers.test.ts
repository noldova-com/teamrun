/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";

import "@noldova/context.core";

import { RunningProcess } from "../../processes/running-process.ts";
import { OpeningFolder } from "../opening-folder.ts";
import { ProfileException } from "../profile.exception.ts";
import { StoppedRuns } from "./fixtures/stopped-runs.fixture.ts";

describe("OpeningLeftovers", () => {
  let runs: StoppedRuns;

  beforeEach(() => {
    runs = new StoppedRuns();
  });

  afterEach(async () => runs.releaseAsync());

  it("removes the folders that killed runs left, with everything in them", async () => {
    const folders = [await runs.startStoppedAsync(), await runs.startStoppedAsync()];
    assert.ok(folders.every(t => existsSync(path.join(t, "released", "chats.db"))));

    await runs.clearAsync();

    assert.deepEqual(readdirSync(runs.root), []);
    assert.deepEqual([...runs.log].sort(), folders.map(t => `removed ${t}, which a stopped run left`).sort());
  });

  it("leaves the folder of a run that is still going, and removes it once that run was killed", async () => {
    const folder = await runs.startAsync();

    await runs.clearAsync();
    assert.ok(existsSync(path.join(folder, "released", "chats.db")));
    assert.match(runs.log.join(), /^left .* alone: .*database is locked/);
    await runs.killAsync(folder);
    await runs.clearAsync();

    assert.equal(existsSync(folder), false);
  });

  it("leaves a killed run's folder while a program it started still uses it, and removes it once that one ended", async () => {
    const folder = await runs.startStoppedAsync();
    const app = await runs.openWithAsync(folder);

    await runs.clearAsync();
    assert.ok(existsSync(path.join(folder, "released", "chats.db")));
    assert.deepEqual(runs.log, [`left ${folder} alone: a program still uses it`]);
    await StoppedRuns.endAsync(app);
    await runs.clearAsync();

    assert.equal(existsSync(folder), false);
  });

  it("goes by the system's own list, also when the terminal's width would cut the program's command line before the folder", async () => {
    const width = process.env["COLUMNS"];
    const folder = await runs.startStoppedAsync();
    const app = await runs.openWithAsync(folder);
    process.env["COLUMNS"] = "80";
    try {
      await runs.clearAsync(() => RunningProcess.readAll());
      assert.ok(existsSync(path.join(folder, "released", "chats.db")));
      await StoppedRuns.endAsync(app);
      await runs.clearAsync(() => RunningProcess.readAll());
    }
    finally {
      if (Object.isUndefined(width))
        delete process.env["COLUMNS"];
      else
        process.env["COLUMNS"] = width;
    }

    assert.equal(existsSync(folder), false);
    assert.deepEqual(runs.log, [`left ${folder} alone: a program still uses it`, `removed ${folder}, which a stopped run left`]);
  });

  it("leaves a killed run's folder when the running programs can't be listed", async () => {
    const folder = await runs.startStoppedAsync();

    await runs.clearAsync(() => {
      throw new ProfileException("no list");
    });

    assert.ok(existsSync(path.join(folder, "released", "chats.db")));
    assert.deepEqual(runs.log, [`left ${folder} alone: ${String(new ProfileException("no list"))}`]);
  });

  it("leaves everything that no run's own record proves to be a run's", async () => {
    const stopped = await runs.startStoppedAsync();
    const other = path.join(runs.root, "other");
    cpSync(stopped, other, { recursive: true });
    const bare = path.join(runs.root, `${OpeningFolder.PREFIX}bare`);
    const copied = path.join(runs.root, `${OpeningFolder.PREFIX}copied`);
    const folderAsRecord = path.join(runs.root, `${OpeningFolder.PREFIX}folder`);
    const linked = path.join(runs.root, `${OpeningFolder.PREFIX}linked`);
    const damaged = path.join(runs.root, `${OpeningFolder.PREFIX}damaged`);
    mkdirSync(bare);
    writeFileSync(path.join(bare, "mine.txt"), "Mine.");
    cpSync(stopped, copied, { recursive: true });
    mkdirSync(path.join(folderAsRecord, OpeningFolder.RECORD), { recursive: true });
    symlinkSync(other, linked, "junction");
    mkdirSync(damaged);
    writeFileSync(path.join(damaged, OpeningFolder.RECORD), "Not a database, but long enough to look like one at first.");
    const file = path.join(runs.root, `${OpeningFolder.PREFIX}file`);
    writeFileSync(file, "Mine.");

    await runs.clearAsync();

    assert.deepEqual(readdirSync(runs.root).sort(), [other, bare, copied, folderAsRecord, linked, damaged, file].map(t => path.basename(t)).sort());
    assert.equal(readFileSync(path.join(bare, "mine.txt"), "utf8"), "Mine.");
    assert.ok(existsSync(path.join(copied, "released", "chats.db")));
    assert.ok(existsSync(path.join(other, "released", "chats.db")));
    assert.deepEqual(readdirSync(bare), ["mine.txt"]);
    for (const folder of [bare, copied, folderAsRecord])
      assert.ok(runs.log.includes(`left ${folder} alone: it isn't known to be an earlier run's`));
  });

  it("removes a finished run's own folder, and nothing beside it", async () => {
    mkdirSync(path.join(runs.root, "other"));
    const folder = await runs.createAsync(() => runs.listOpen());
    writeFileSync(path.join(folder.path, "chats.db"), "Made-up chats.");

    await folder.removeAsync();

    assert.deepEqual(readdirSync(runs.root), ["other"]);
  });

  it("copies the data once the programs that used it have ended", async () => {
    let reads = 0;
    const folder = await runs.createAsync(() => reads++ === 0 ? [new RunningProcess(1, `app --data-dir=${folder.path}`)] : [], 60_000);
    const [from, to] = ["seeded", "released"].map(t => path.join(folder.path, t));
    mkdirSync(String(from));
    writeFileSync(path.join(String(from), "chats.db"), "Made-up chats.");

    await folder.copyAsync(String(from), String(to));
    const copied = readFileSync(path.join(String(to), "chats.db"), "utf8");
    await folder.removeAsync();

    assert.deepEqual([copied, reads, readdirSync(runs.root)], ["Made-up chats.", 3, []]);
  });

  for (const [name, read, reason] of [
    ["a program still uses it", (folder: string) => [new RunningProcess(1, `runtime-entry ${folder}`)], "a program still uses it"],
    ["the running programs can't be listed", () => {
      throw new ProfileException("no list");
    }, `the running programs can't be listed (${String(new ProfileException("no list"))})`]
  ] as const)
    it(`copies no data and leaves the folder for the next run when ${name}`, async () => {
      const folder = await runs.createAsync(() => read(folder.path));
      const [from, to] = ["seeded", "released"].map(t => path.join(folder.path, t));
      mkdirSync(String(from));
      writeFileSync(path.join(String(from), "chats.db"), "Made-up chats.");

      await assert.rejects(folder.copyAsync(String(from), String(to)), new ProfileException(`The data isn't copied, since it could still change: ${reason}.`));
      await folder.removeAsync();
      const left = [existsSync(String(to)), existsSync(path.join(String(from), "chats.db"))];
      await runs.clearAsync();

      assert.deepEqual([left, readdirSync(runs.root)], [[false, true], []]);
      assert.deepEqual(runs.log, [`left ${folder.path} for the next run to remove: ${reason}`, `removed ${folder.path}, which a stopped run left`]);
    });
});
