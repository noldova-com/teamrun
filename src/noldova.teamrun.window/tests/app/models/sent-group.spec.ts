/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SentGroup } from "../../../src/app/models/sent-group";
import { SentMessage } from "../../../src/app/models/sent-message";
import { SendSteps } from "../../fixtures/send-steps.fixture";

describe("SentGroup", () => {
  it("is named by the earliest message it holds", () => {
    const messages = [4, 2, 6].map(t => new SentMessage(t, "c2", null, SendSteps.recipients("Bob"), "Hi"));
    const group = new SentGroup(messages);

    expect([group.sequence, group.messages]).toEqual([2, messages]);
  });
});
