/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageFocus } from "../../../src/app/models/message-focus";

describe("MessageFocus", () => {
  it("keeps the message to focus, by default not a plan and no step", () => {
    const focuses = [new MessageFocus("c1", "m1", 3), new MessageFocus("c1", "m2", 4, true, 2)];

    expect(focuses.map(t => [t.conversationId, t.messageId, t.sequence, t.isPlan, t.step]))
      .toEqual([["c1", "m1", 3, false, null], ["c1", "m2", 4, true, 2]]);
  });

  it("moves to another number with everything else kept", () => {
    expect(new MessageFocus("c1", "m2", 4, true, 2, "found").withSequence(7)).toEqual(new MessageFocus("c1", "m2", 7, true, 2, "found"));
  });
});
