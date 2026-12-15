/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SourceArrangement } from "../../../src/app/models/source-arrangement";
import { SourcePlace } from "../../../src/app/models/source-place";
import { SourceRow } from "../../../src/app/models/source-row";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("SourceArrangement", () => {
  it("places a message it doesn't hold after nothing, in no group and with no empty reply", () => {
    const arrangement = new SourceArrangement([]);

    expect([arrangement.placeOf("m1"), arrangement.runOf("m1"), arrangement.runBefore("m1"), arrangement.emptyRepliesTo("m1"), arrangement.answeredBy("m1")])
      .toEqual([new SourcePlace(0, null), null, null, [], null]);
  });

  it("continues nothing for a wake's reply with no message before it, and places the next message after it", () => {
    const { reply } = SampleData;
    const next = SampleData.wake("m1", reply.chatId, reply.sequence + 1, "Build done");
    const arrangement = new SourceArrangement([new SourceRow(reply, null, false, null, 0, true), new SourceRow(next, null, false, null, 0, false)]);

    expect([arrangement.runs, arrangement.placeOf(reply.id), arrangement.placeOf("m1")]).toEqual([[], new SourcePlace(0, null), new SourcePlace(0, reply)]);
  });
});
