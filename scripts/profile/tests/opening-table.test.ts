/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { OpeningChat } from "../opening-chat.ts";
import { OpeningTable } from "../opening-table.ts";
import { ProfileException } from "../profile.exception.ts";
import { OpeningSight } from "./fixtures/opening-sight.fixture.ts";
import { OpeningTableFixture } from "./fixtures/opening-table.fixture.ts";

describe("OpeningTable", () => {
  it("shows both versions for each chat and action", () => {
    const lines = String(OpeningTableFixture.with(OpeningChat.HEAVY, OpeningTable.AGAIN, 200, 210)).split("\n");
    assert.equal(lines.length, 33);
    assert.equal(lines[0], "| Chat | Median (slowest, or most) of | 0.0.37 | this version | Between the two builds of 0.0.37, of this version | |");
    assert.equal(lines[2], "| 26500 messages | first opening | 0.20 s (0.20 s) | 0.21 s (0.21 s) | 0.00 s, 0.00 s |  |");
    assert.equal(lines[3], "| 26500 messages | first opening, last change | 0.20 s (0.20 s) | 0.21 s (0.21 s) | 0.00 s, 0.00 s |  |");
    assert.equal(lines[4], "| 26500 messages | first opening, changes after it shows | 0 (0) | 0 (0) |  |  |");
  });

  it("lets the release go when nothing is clearly slower", () => {
    const table = OpeningTableFixture.with(OpeningChat.HEAVY, OpeningTable.AGAIN, 200, 210);
    assert.equal(table.isHoldingRelease, false);
    assert.equal(table.verdict, "Nothing that was compared is clearly slower or changes more often.");
  });

  it("holds the release for what is clearly slower, and names only that", () => {
    const table = OpeningTableFixture.with(OpeningChat.HEAVY, OpeningTable.AGAIN, 200, 400);
    assert.equal(table.isHoldingRelease, true);
    assert.equal(table.verdict, "Clearly slower, so it holds the release: 2700 messages, opening again; 2700 messages, opening again, last change.");
    assert.match(String(table), /\| 2700 messages \| opening again \| 0\.20 s \(0\.20 s\) \| 0\.40 s \(0\.40 s\) \| 0\.00 s, 0\.00 s \| clearly slower \|/u);
  });

  for (const action of [OpeningTable.FIRST, OpeningTable.AGAIN])
    it(`holds the release when neither version showed a chat's message on its ${action}`, () => {
      const table = OpeningTableFixture.with(OpeningChat.SMALL, action, null, null);
      assert.equal(table.isHoldingRelease, true);
      assert.equal(table.verdict, `Not measured, since neither version showed the message, so it holds the release: 50 messages, ${action}.`);
    });

  it("names a jump that neither version finished, which holds nothing", () => {
    const table = OpeningTableFixture.with(OpeningChat.HEAVY, OpeningTable.JUMP, null, null);
    assert.equal(table.isHoldingRelease, false);
    assert.equal(table.verdict, "Nothing that was compared is clearly slower or changes more often.\n"
      + "Not compared, since neither version reached the first message in time: 2700 messages, jump to the first message.");
    assert.match(String(table), /\| 2700 messages \| jump to the first message \| not reached \| not reached \| not known, not known \| not compared \|/u);
  });

  it("holds the release for a jump only the last release finished", () => {
    assert.equal(OpeningTableFixture.with(OpeningChat.HEAVY, OpeningTable.JUMP, 200, null).isHoldingRelease, true);
    assert.equal(OpeningTableFixture.with(OpeningChat.HEAVY, OpeningTable.JUMP, null, 200).isHoldingRelease, false);
  });

  it("holds the release for an opening that shows as early but goes on changing for longer", () => {
    const table = OpeningTableFixture.withSights(OpeningChat.FOLDED, OpeningTable.KEPT, new OpeningSight(200, 300, 2), new OpeningSight(200, 900, 2));
    assert.equal(table.isHoldingRelease, true);
    assert.equal(table.verdict, "Clearly slower, so it holds the release: 600 messages, opening at a kept place, last change.");
  });

  it("holds the release for an opening that changes more often once it shows, not for one that changes as often or less", () => {
    const table = (released: number, current: number): OpeningTable => OpeningTableFixture.withSights(OpeningChat.FOLDED, OpeningTable.FIRST,
      new OpeningSight(200, 300, released), new OpeningSight(200, 300, current));
    assert.equal(table(1, 2).verdict, "Changes more often after it shows, so it holds the release: 600 messages, first opening.");
    assert.match(String(table(1, 2)), /\| 600 messages \| first opening, changes after it shows \| 1 \(1\) \| 2 \(2\) \|  \| more changes \|/u);
    assert.deepEqual([table(1, 2), table(2, 2), table(2, 1)].map(t => t.isHoldingRelease), [true, false, false]);
  });

  it("shows how far the two builds of each version are apart, and doesn't take a difference no larger than that for a slowdown", () => {
    const table = OpeningTableFixture.with(OpeningChat.HEAVY, OpeningTable.AGAIN, 200, 210);
    for (let start = 0; start < 5; start++)
      table.add(false, 2, OpeningChat.HEAVY, OpeningTable.AGAIN, new OpeningSight(700));
    assert.match(String(table), /\| 2700 messages \| opening again \| 0\.20 s \(0\.20 s\) \| 0\.70 s \(0\.70 s\) \| 0\.00 s, 0\.49 s \| clearly slower \|/u);
    for (let start = 0; start < 5; start++) {
      table.add(true, 1, OpeningChat.HEAVY, OpeningTable.AGAIN, new OpeningSight(200));
      table.add(true, 2, OpeningChat.HEAVY, OpeningTable.AGAIN, new OpeningSight(1000));
    }
    assert.match(String(table), /\| 2700 messages \| opening again \| 0\.20 s \(1\.00 s\) \| 0\.70 s \(0\.70 s\) \| 0\.80 s, 0\.49 s \|  \|/u);
    assert.equal(table.isHoldingRelease, false);
  });

  for (const isReleased of [true, false])
    it(`asks for another run when ${isReleased ? "a build of the release" : "a build of this version"} reached too little to compare the two builds`, () => {
      const table = OpeningTableFixture.with(OpeningChat.SMALL, OpeningTable.JUMP, 200, 200);
      for (const time of isReleased ? [200, null, null] : [600, 600, 600, null, null, null, null])
        table.add(isReleased, 2, OpeningChat.HEAVY, OpeningTable.JUMP, new OpeningSight(time));
      if (isReleased)
        for (let start = 0; start < 5; start++)
          for (const build of [1, 2])
            table.add(false, build, OpeningChat.HEAVY, OpeningTable.JUMP, new OpeningSight(600));
      assert.equal(table.isHoldingRelease, false);
      assert.match(String(table), /\| 2700 messages \| jump to the first message \| .* \| (?:not known, 0\.\d\d s|0\.00 s, not known) \| run again \|/u);
      assert.equal(table.verdict, "Nothing that was compared is clearly slower or changes more often.\n"
        + "Slower, but one of a version's two builds reached it too seldom to compare them, so run this again: 2700 messages, jump to the first message.");
    });

  it("refuses an action it has no row for", () => {
    assert.throws(() => new OpeningTable("0.0.37").add(true, 1, OpeningChat.SMALL, "closing", new OpeningSight(1, 1, 0)), new ProfileException("The table has no row for \"the release, small, closing\"."));
  });
});
