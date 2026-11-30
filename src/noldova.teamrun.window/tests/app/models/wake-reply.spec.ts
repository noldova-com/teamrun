/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageStatus } from "@noldova/teamrun.protocol";

import { WakeReply } from "../../../src/app/models/wake-reply";

describe("WakeReply", () => {
  it("keeps a reply's teammate name, status and text, or none", () => {
    expect([new WakeReply("Alice", MessageStatus.Completed, "Done"), new WakeReply("Bob", MessageStatus.Failed, null)].map(t => [t.name, t.status, t.text]))
      .toEqual([["Alice", MessageStatus.Completed, "Done"], ["Bob", MessageStatus.Failed, null]]);
  });
});
