/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OrganizationRunningReply } from "../../../src/app/models/organization-running-reply";

describe("OrganizationRunningReply", () => {
  it("keeps the chat, the text and how long it has run", () => {
    const reply = new OrganizationRunningReply("c1", "Writing the plan", "1m");

    expect([reply.chatId, reply.text, reply.lasted]).toEqual(["c1", "Writing the plan", "1m"]);
  });
});
