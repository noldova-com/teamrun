/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PullRequestTimer } from "../../../src/app/services/pull-request-timer";

describe("PullRequestTimer", () => {
  it("tells the time and whether the window has the focus, runs a tick once its time has come, and not once it is cancelled", async () => {
    const timer = new PullRequestTimer();
    const before = Date.now();
    let isCancelledRun = false;

    expect(timer.now()).toBeGreaterThanOrEqual(before);
    expect(timer.isFocused()).toBe(document.hasFocus());
    timer.after(0, () => {
      isCancelledRun = true;
    })();
    await new Promise<void>(resolve => timer.after(1, resolve));
    expect(isCancelledRun).toBe(false);
  });
});
