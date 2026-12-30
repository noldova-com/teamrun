/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import { DataDirectory, ModuleDatabase } from "@noldova/desktop.runtime";
import { DetailKind } from "@noldova/teamrun.protocol";
import { HostedMigrations } from "@noldova/teamrun.runtime";

import { OpeningChat } from "../opening-chat.ts";
import { OpeningMessages } from "../opening-messages.ts";
import { UpdateTimes } from "../update-times.ts";

describe("the update before release", () => {
  it("times only the steps after the ones already in a module database", async t => {
    const folder = mkdtempSync(path.join(tmpdir(), "update-times-"));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    const earlier = HostedMigrations.all.slice(0, -2);
    const database = await ModuleDatabase.openAsync(new DataDirectory(folder), "teamrun", earlier);
    database[Symbol.dispose]();

    const report = await UpdateTimes.measureAsync(folder, process.stderr);
    assert.deepEqual(report.split("\n").slice(1).map(line => line.split(" ")[1]), HostedMigrations.all.slice(-2).map(step => step.id));
    assert.match(await UpdateTimes.measureAsync(folder, process.stderr), /no new migration steps/u);
  });

  it("names each pending step and flags only those over ten seconds", () => {
    let clock = 0;
    const progress = new UpdateTimes(() => clock);
    progress.reportUnmeasured("backup");
    clock += 20_000;
    progress.report();
    for (const duration of [10_000, 10_001]) {
      progress.reportUnmeasured("migrate");
      clock += duration;
      progress.report();
    }
    assert.equal(progress.format(["first", "second"], clock),
      "Database open including backup and update took 40001 ms.\n- first took 10000 ms.\n- second took 10001 ms. **Over 10 seconds**");
  });

  it("distinguishes an unchanged database from missing timings", () => {
    const progress = new UpdateTimes();
    assert.match(progress.format([], 20), /no new migration steps/u);
    assert.throws(() => progress.format(["missing"], 20), /Expected timings/u);
  });

  it("seeds a later wake that finished before the earlier reply only for the update", () => {
    for (const update of [false, true]) {
      const messages = new OpeningMessages(OpeningChat.HEAVY, "chat").compose(0, update);
      const rows = Array.from(messages.take(4));
      const held = rows[1];
      const wake = rows[3];
      assert.ok(held?.endedAt && wake?.endedAt);
      assert.equal(wake.endedAt < held.endedAt, update);
      assert.equal(wake.details[0]?.kind === DetailKind.Note, update);
      assert.equal(wake.endedAt < (held.details[0]?.createdAt ?? ""), update);
    }
  });
});
