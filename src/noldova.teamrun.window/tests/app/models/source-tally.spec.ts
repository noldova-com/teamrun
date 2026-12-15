/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { Message, MessageAuthor, MessageStatus } from "@noldova/teamrun.protocol";

import { SourceLine } from "../../../src/app/models/source-line";
import { SourceRow } from "../../../src/app/models/source-row";
import { SourceTally } from "../../../src/app/models/source-tally";
import { Required } from "../../fixtures/required.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("SourceTally", () => {
  it("counts the lines and what the replies sent, names each sender once, and spans all of them by their place in the chat", () => {
    const messages = [1, 2, 3, 4].map(t => new Message(`m${t}`, "c1", t, MessageAuthor.User, null, MessageStatus.Completed, [], null,
      SampleData.timestamp, null, SampleData.timestamp));
    const lines = [2, 1, 2].map(t => new SourceLine(Required.of(messages[t]), t === 1 ? "Alice" : "Bob"));
    const replies = [new SourceRow(Required.of(messages[3]), null, false, null, 2, false), new SourceRow(Required.of(messages[0]), null, false, null, 1, false)];
    const tally = new SourceTally(lines, replies);

    expect([tally.count, tally.sentCount, tally.names, tally.first.id, tally.last.id]).toEqual([3, 3, ["Bob", "Alice"], "m1", "m4"]);
  });
});
