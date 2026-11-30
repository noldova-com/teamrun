/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ConversationWindow } from "../../../src/app/models/conversation-window";

describe("ConversationWindow", () => {
  it("starts with its chat's id, nothing loaded and no holders", () => {
    const opened = new ConversationWindow("c1");

    expect([opened.conversationId, opened.history(), opened.index(), opened.pendingPosition(), opened.isLoaded(), opened.holders, opened.generation,
      opened.loading]).toEqual(["c1", null, [], null, false, 0, 0, null]);
  });
});
