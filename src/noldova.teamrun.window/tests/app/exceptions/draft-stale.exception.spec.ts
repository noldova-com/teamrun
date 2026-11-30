/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DraftStaleException } from "../../../src/app/exceptions/draft-stale.exception";
import { WindowException } from "../../../src/app/exceptions/window.exception";
import { Resources } from "../../../src/resources";

describe("DraftStaleException", () => {
  it("carries its name and says another window changed the draft", () => {
    const exception = new DraftStaleException();

    expect([exception instanceof WindowException, exception.name, exception.message]).toEqual([true, "DraftStaleException", Resources.draftStale]);
  });
});
