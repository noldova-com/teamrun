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

const actions = [OpeningTable.FIRST, OpeningTable.AGAIN, OpeningTable.JUMP];

function tableOf(slowed: number): OpeningTable {
  const table = new OpeningTable("0.0.37");
  for (const chat of OpeningChat.ALL)
    for (const action of actions) {
      table.add(true, chat, action, 200);
      table.add(false, chat, action, chat === OpeningChat.HEAVY && action === OpeningTable.AGAIN ? slowed : 210);
    }
  return table;
}

describe("OpeningTable", () => {
  it("shows both versions for each chat and action", () => {
    const lines = String(tableOf(210)).split("\n");
    assert.equal(lines.length, 11);
    assert.equal(lines[0], "| Chat | Median (slowest) of | 0.0.37 | this version | |");
    assert.equal(lines[2], "| 26500 messages | first opening | 0.20 s (0.20 s) | 0.21 s (0.21 s) |  |");
  });

  it("names only what is clearly slower", () => {
    assert.deepEqual(tableOf(210).slower, []);
    assert.deepEqual(tableOf(400).slower, ["2700 messages, opening again"]);
    assert.match(String(tableOf(400)), /\| 2700 messages \| opening again \| 0\.20 s \(0\.20 s\) \| 0\.40 s \(0\.40 s\) \| clearly slower \|/);
  });
});
