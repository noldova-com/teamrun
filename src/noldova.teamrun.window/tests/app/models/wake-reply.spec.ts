/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageStatus } from "@noldova/teamrun.protocol";

import { AskedMessage } from "../../../src/app/models/asked-message";
import { WakeEnding } from "../../../src/app/models/wake-ending";
import { WakeReply } from "../../../src/app/models/wake-reply";

describe("WakeReply", () => {
  it("keeps a reply's teammate name, status and text, or none", () => {
    expect([new WakeReply("Alice", MessageStatus.Completed, "Done"), new WakeReply("Bob", MessageStatus.Failed, null)].map(t => [t.name, t.status, t.text]))
      .toEqual([["Alice", MessageStatus.Completed, "Done"], ["Bob", MessageStatus.Failed, null]]);
  });

  it("joins the replies one stop ended into one, with each message they were for, and keeps other replies in their order", () => {
    const stopped = (name: string, stop: string, asked: string, isUnread: boolean, text: string | null = null): WakeReply =>
      new WakeReply(name, MessageStatus.Cancelled, text, new WakeEnding(null, stop, null, [new AskedMessage(asked, isUnread)]));
    const joined = WakeReply.joinStops([stopped("Bob", "s1", "Fix *it*", false, "Half done."), new WakeReply("Dave", MessageStatus.Failed, null), stopped("Bob", "s1", "Test it", true),
      stopped("Carol", "s2", "Read it", true), stopped("Carol", "s1", "Ship it", true, "Shipping."), new WakeReply("Erin", MessageStatus.Failed, null, new WakeEnding("It broke"))]);

    expect(joined.map(t => [t.name, t.outcome, t.words])).toEqual([
      ["Bob, Carol", "3 replies stopped by you", "3 replies stopped by you\n\nHalf done.\n\nShipping.\n\nFor the messages:\n\n- Fix \\*it\\*\n- Test it (not read)\n- Ship it (not read)"],
      ["Dave", "Failed", null],
      ["Carol", "Stopped by you", "Stopped by you\n\nFor the message:\n\n- Read it (not read)"],
      ["Erin", "Failed: It broke", "Failed: It broke"]]);
    expect(joined.map(t => t.isAnswered)).toEqual([true, false, true, true]);
  });
});
