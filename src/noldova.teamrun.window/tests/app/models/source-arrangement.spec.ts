/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LineClaim } from "../../../src/app/models/line-claim";
import { SourceArrangement } from "../../../src/app/models/source-arrangement";
import { SourcePlace } from "../../../src/app/models/source-place";
import { SourceRow } from "../../../src/app/models/source-row";
import { ChainRows } from "../../fixtures/chain-rows.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("SourceArrangement", () => {
  it("places a message it doesn't hold after nothing, in no group and with no empty reply", () => {
    const arrangement = new SourceArrangement([]);

    expect([arrangement.placeOf("m1"), arrangement.runOf("m1"), arrangement.lineBefore("m1"), arrangement.lineOf("m1"),
      arrangement.emptyRepliesTo("m1"), arrangement.answeredBy("m1")])
      .toEqual([new SourcePlace(0, null), null, null, null, [], null]);
  });

  it("leaves a wake's reply whose first reply is in no line on its own, and places the next message after it", () => {
    const { reply } = SampleData;
    const next = SampleData.wake("m1", reply.chatId, reply.sequence + 1, "Build done");
    const arrangement = new SourceArrangement([new SourceRow(reply, null, false, null, 0, new LineClaim("m0", true)),
      new SourceRow(next, null, false, null, 0, null)]);

    expect([arrangement.runs, arrangement.placeOf(reply.id), arrangement.placeOf("m1")]).toEqual([[], new SourcePlace(0, null), new SourcePlace(0, reply)]);
  });

  it("gives a group only the replies whose start is in it, also once another message came between two groups", () => {
    const rows = [ChainRows.from("m0", 0), ChainRows.reply("m1", 1, "m0"), ChainRows.reply("m2", 2, null), ChainRows.from("m3", 3),
      ChainRows.reply("m4", 4, "m3"), ChainRows.reply("m5", 5, "m1")];
    const arrangement = new SourceArrangement(rows);

    expect(["m1", "m4", "m5"].map(t => arrangement.lineOf(t)?.workers.map(u => u.id) ?? null)).toEqual([["m1"], ["m4"], null]);
  });

  it("takes a reply whose start isn't loaded only into a group at the page's start", () => {
    const atStart = new SourceArrangement([ChainRows.reply("m1", 1, "m0", false), ChainRows.from("m2", 2), ChainRows.reply("m3", 3, "m0", false)]);
    const later = new SourceArrangement([ChainRows.reply("m1", 1, null), ChainRows.from("m2", 2), ChainRows.reply("m3", 3, "m0", false)]);

    expect([atStart, later].map(t => t.lineOf("m3")?.workers.map(u => u.id) ?? null)).toEqual([["m1", "m3"], null]);
  });
});
