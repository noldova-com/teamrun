/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DialogBackdrop } from "./dialog-backdrop.fixture";

describe("DialogBackdrop", () => {
  describe("goneAsync", () => {
    const added: Element[] = [];
    const backdrop = (): HTMLElement => {
      const element = document.createElement("div");
      element.classList.add("cdk-overlay-backdrop");
      document.body.append(element);
      added.push(element);
      return element;
    };
    const tracked = (work: Promise<void>): { readonly done: () => boolean; readonly work: Promise<void> } => {
      let done = false;
      return { done: () => done, work: work.then(() => {
        done = true;
      }) };
    };

    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      for (const element of added.splice(0))
        element.remove();
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it("waits for a backdrop the page removes 1.5 s later, and settles only once it is removed", async () => {
      const shown = backdrop();
      setTimeout(() => shown.remove(), 1_500);

      const gone = tracked(DialogBackdrop.goneAsync());
      await vi.advanceTimersByTimeAsync(1_499);
      const doneBefore = gone.done();
      await vi.advanceTimersByTimeAsync(1);
      await gone.work;

      expect([doneBefore, gone.done(), vi.getTimerCount()]).toEqual([false, true, 0]);
    });

    it("doesn't count a backdrop moved into another host as gone, and settles once that host is removed", async () => {
      const shown = backdrop();
      const host = document.createElement("div");
      document.body.append(host);
      added.push(host);

      const gone = tracked(DialogBackdrop.goneAsync());
      host.append(shown);
      await vi.advanceTimersByTimeAsync(0);
      const doneWhileMoved = gone.done();
      host.remove();
      await gone.work;

      expect([doneWhileMoved, gone.done()]).toEqual([false, true]);
    });

    it("settles at once, leaving no timer, when the backdrop is already gone", async () => {
      backdrop().remove();

      await DialogBackdrop.goneAsync();

      expect(vi.getTimerCount()).toBe(0);
    });

    it("keeps waiting for 10 s while a backdrop stays, then rejects naming the fade and disconnects its observer", async () => {
      backdrop();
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
