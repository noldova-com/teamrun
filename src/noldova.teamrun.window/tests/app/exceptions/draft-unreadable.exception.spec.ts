/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DraftUnreadableException } from "../../../src/app/exceptions/draft-unreadable.exception";
import { WindowException } from "../../../src/app/exceptions/window.exception";
import { Resources } from "../../../src/resources";

describe("DraftUnreadableException", () => {
  it("carries its name, its chat and its cause, and says why the draft couldn't be read", () => {
    const cause = new Error("The file is locked.");
    const exception = new DraftUnreadableException("c1", cause);

    expect([exception instanceof WindowException, exception.name, exception.conversationId, exception.message, exception.reason, exception.cause])
      .toEqual([true, "DraftUnreadableException", "c1", Resources.formatDraftUnreadable("The file is locked."), "The file is locked.", cause]);
  });
});
