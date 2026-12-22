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

  it("tells when the window is shown again and when it is hidden, each only then, and nothing once it is released", () => {
    const timer = new PullRequestTimer();
    let isHidden = false;
    let shown = 0;
    let hides = 0;
    const hidden = vi.spyOn(document, "hidden", "get").mockImplementation(() => isHidden);
    const releases = [timer.onShown(() => shown++), timer.onHidden(() => hides++)];
    const change = (value: boolean): void => {
      isHidden = value;
      document.dispatchEvent(new Event("visibilitychange"));
    };
    try {
      change(true);
      expect([timer.isHidden(), shown, hides]).toEqual([true, 0, 1]);
      change(false);
      expect([timer.isHidden(), shown, hides]).toEqual([false, 1, 1]);
      for (const release of releases)
        release();
      change(true);
      change(false);
      expect([shown, hides]).toEqual([1, 1]);
    }
    finally {
      for (const release of releases)
        release();
      hidden.mockRestore();
    }
  });
});
