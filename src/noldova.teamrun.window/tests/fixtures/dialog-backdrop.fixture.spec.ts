/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DialogBackdrop } from "./dialog-backdrop.fixture";
import { PageBackdrops } from "./page-backdrops.fixture";
import { TrackedWork } from "./tracked-work.fixture";

describe("DialogBackdrop", () => {
  describe("goneAsync", () => {
    const page = new PageBackdrops();

    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      page.removeAll();
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it("still waits 1.5 s on for a backdrop that stays, and settles only once it is removed", async () => {
      const shown = page.show();

      const gone = new TrackedWork(DialogBackdrop.goneAsync());
      await vi.advanceTimersByTimeAsync(1_500);
      const doneBefore = gone.isDone();
      shown.remove();
      await gone.settled;

      expect([doneBefore, gone.isDone(), vi.getTimerCount()]).toEqual([false, true, 0]);
    });

    it("doesn't count a backdrop moved into another host as gone, and settles once that host is removed", async () => {
      const shown = page.show();
      const host = page.host();

      const gone = new TrackedWork(DialogBackdrop.goneAsync());
      host.append(shown);
      await vi.advanceTimersByTimeAsync(0);
      const doneWhileMoved = gone.isDone();
      host.remove();
      await gone.settled;

      expect([doneWhileMoved, gone.isDone()]).toEqual([false, true]);
    });

    it("ends a backdrop's fade, so one that goes after a fade of a minute is gone at once", async () => {
      const shown = page.show();
      shown.style.transition = "opacity 60s";
      shown.style.opacity = "1";
      const before = getComputedStyle(shown).opacity;
      shown.addEventListener("transitionend", () => shown.remove());
      shown.style.opacity = "0";

      await DialogBackdrop.goneAsync();

      expect([before, shown.isConnected, vi.getTimerCount()]).toEqual(["1", false, 0]);
    });

    it("settles at once, leaving no timer, when the page has no backdrop", async () => {
      await DialogBackdrop.goneAsync();

      expect(vi.getTimerCount()).toBe(0);
    });

    it("keeps waiting for 10 s while a backdrop stays, then rejects naming the fade and disconnects its observer", async () => {
      page.show();
      const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect");
      let failure: unknown = null;

      const gone = DialogBackdrop.goneAsync().catch((t: unknown) => {
        failure = t;
      });
      await vi.advanceTimersByTimeAsync(9_999);
      const failedEarly = failure !== null;
      await vi.advanceTimersByTimeAsync(1);
      await gone;

      expect([failedEarly, failure instanceof Error ? failure.message : failure, disconnect.mock.calls.length, vi.getTimerCount()])
        .toEqual([false, "The dialog's backdrop fading out did not happen within 10000 ms.", 1, 0]);
    });
  });
});
