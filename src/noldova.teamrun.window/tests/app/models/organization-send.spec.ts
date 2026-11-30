/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OrganizationSend } from "../../../src/app/models/organization-send";

describe("OrganizationSend", () => {
  it("keeps the flow, the teammate and the chat it goes to", () => {
    const send = new OrganizationSend("f1", "ada", "c2");

    expect([send.flowId, send.teammateId, send.toChatId]).toEqual(["f1", "ada", "c2"]);
  });
});
