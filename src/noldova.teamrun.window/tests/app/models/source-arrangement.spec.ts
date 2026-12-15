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
});
