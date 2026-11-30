/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ChatSpeed } from "../../../src/app/models/chat-speed";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("ChatSpeed", () => {
  it("reads a reply's speed from its provenance, only when a speed was asked for, and none from a message without provenance", () => {
    const speeds = [SampleData.replyWithSpeed("fast", "fast", null), SampleData.replyWithSpeed("fast", null, "Not on this plan."),
      SampleData.replyWithSpeed(null, "fast", "Not on this plan."), SampleData.userMessage].map(t => ChatSpeed.ofMessage(t));

    expect(speeds.map(t => Object.isNull(t) ? null : [t.conversationId, t.teammateId, t.sequence, t.unavailable, t.served]))
      .toEqual([["c1", "alice", 1, null, "fast"], ["c1", "alice", 1, "Not on this plan.", null], ["c1", "alice", 1, null, null], null]);
  });

  it("keeps one speed per chat and teammate, the latest reply's, and ignores none", () => {
    const first = new ChatSpeed("c1", "alice", 2, null, "fast");
    const other = new ChatSpeed("c1", "bob", 1, null, null);
    const older = new ChatSpeed("c1", "alice", 1, "Not on this plan.");
    const newer = new ChatSpeed("c1", "alice", 3, null, "standard");

    expect([ChatSpeed.merge([first], null), ChatSpeed.merge([first], other), ChatSpeed.merge([first, other], older), ChatSpeed.merge([first, other], newer)])
      .toEqual([[first], [first, other], [first, other], [other, newer]]);
  });

  it("replaces a reply's speed with its own update, which comes with the same sequence", () => {
    const running = new ChatSpeed("c1", "alice", 2, null, null);
    const other = new ChatSpeed("c1", "bob", 1, null, null);
    const updated = new ChatSpeed("c1", "alice", 2, null, "fast");

    expect(ChatSpeed.merge([running, other], updated)).toEqual([other, updated]);
  });
});
