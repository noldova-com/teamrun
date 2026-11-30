/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageStatus } from "@noldova/teamrun.protocol";

import { WakeReceived } from "../../../src/app/models/wake-received";
import { WakeReply } from "../../../src/app/models/wake-reply";
import { WakeTask } from "../../../src/app/models/wake-task";

describe("WakeReceived", () => {
  it("keeps a wake's chat, replies, end and task, or none", () => {
    const replies = [new WakeReply("Alice", MessageStatus.Completed, "Done")];
    const task = new WakeTask("review", "PR 12", null, null);

    expect([new WakeReceived("c1", replies, "Stopped", task), new WakeReceived(null, [], null, null)].map(t => [t.chatId, t.replies, t.end, t.task]))
      .toEqual([["c1", replies, "Stopped", task], [null, [], null, null]]);
  });
});
