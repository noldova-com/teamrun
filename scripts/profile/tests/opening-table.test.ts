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
import { OpeningTableFixture } from "./fixtures/opening-table.fixture.ts";

describe("OpeningTable", () => {
  it("shows both versions for each chat and action", () => {
    const lines = String(OpeningTableFixture.with(OpeningChat.HEAVY, OpeningTable.AGAIN, 200, 210)).split("\n");
    assert.equal(lines.length, 11);
    assert.equal(lines[0], "| Chat | Median (slowest) of | 0.0.37 | this version | |");
    assert.equal(lines[2], "| 26500 messages | first opening | 0.20 s (0.20 s) | 0.21 s (0.21 s) |  |");
  });

  it("lets the release go when nothing is clearly slower", () => {
    const table = OpeningTableFixture.with(OpeningChat.HEAVY, OpeningTable.AGAIN, 200, 210);
    assert.equal(table.isHoldingRelease, false);
    assert.equal(table.verdict, "Nothing that was compared is clearly slower.");
  });

  it("holds the release for what is clearly slower, and names only that", () => {
    const table = OpeningTableFixture.with(OpeningChat.HEAVY, OpeningTable.AGAIN, 200, 400);
    assert.equal(table.isHoldingRelease, true);
    assert.equal(table.verdict, "Clearly slower, so it holds the release: 2700 messages, opening again.");
    assert.match(String(table), /\| 2700 messages \| opening again \| 0\.20 s \(0\.20 s\) \| 0\.40 s \(0\.40 s\) \| clearly slower \|/u);
  });

  for (const action of [OpeningTable.FIRST, OpeningTable.AGAIN])
    it(`holds the release when neither version showed a chat's newest message on its ${action}`, () => {
      const table = OpeningTableFixture.with(OpeningChat.SMALL, action, null, null);
      assert.equal(table.isHoldingRelease, true);
      assert.equal(table.verdict, `Not measured, since neither version showed the newest message, so it holds the release: 50 messages, ${action}.`);
    });

  it("names a jump that neither version finished, which holds nothing", () => {
    const table = OpeningTableFixture.with(OpeningChat.HEAVY, OpeningTable.JUMP, null, null);
    assert.equal(table.isHoldingRelease, false);
    assert.equal(table.verdict, "Nothing that was compared is clearly slower.\n"
      + "Not compared, since neither version reached the first message in time: 2700 messages, jump to the first message.");
    assert.match(String(table), /\| 2700 messages \| jump to the first message \| not reached \| not reached \| not compared \|/u);
  });

  it("holds the release for a jump only the last release finished", () => {
    assert.equal(OpeningTableFixture.with(OpeningChat.HEAVY, OpeningTable.JUMP, 200, null).isHoldingRelease, true);
    assert.equal(OpeningTableFixture.with(OpeningChat.HEAVY, OpeningTable.JUMP, null, 200).isHoldingRelease, false);
  });

  it("refuses an action it has no row for", () => {
    assert.throws(() => new OpeningTable("0.0.37").add(true, OpeningChat.SMALL, "closing", 1), new ProfileException("The table has no row for \"closing\"."));
  });
});
