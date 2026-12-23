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

  it("keeps the tasks of one wake in their order, its one task as the only one, and none for a chat's reply", () => {
    const task = new WakeTask("command", "Build", null, null);
    const tasks = [task, new WakeTask("subAgent", "Search", "completed", null)];
    const made = [new WakeReceived(null, [], null, null, [], 1, tasks), new WakeReceived(null, [], null, task),
      new WakeReceived("c1", [new WakeReply("Alice", MessageStatus.Completed, "Done")], null, null)];

    expect(made.map(t => [t.tasks, t.isChatReply()])).toEqual([[tasks, false], [[task], false], [[], true]]);
  });

  it("names the replies whose text holds a phrase, whatever its case, or every reply when none or no phrase does", () => {
    const received = new WakeReceived("c1", [new WakeReply("Bob", MessageStatus.Completed, "The login fix is in."), new WakeReply("Carol", MessageStatus.Failed, null),
      new WakeReply("Dave", MessageStatus.Completed, "The tests pass after the fix.")], null, null);

    expect([" TESTS pass ", " fix ", "fix", "deploy", "  ", null].map(t => received.repliesHolding(t))).toEqual([[2], [0], [0, 2], [0, 1, 2], [0, 1, 2], [0, 1, 2]]);
  });
});
