/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Wait } from "./wait.fixture";

describe("Wait", () => {
  const hold = (duration: number): void => {
    const end = performance.now() + duration;
    while (performance.now() < end)
      document.body.getBoundingClientRect();
  };

  describe("until", () => {
    it("doesn't count the time the page is held, so what it shows a few frames later still passes", async () => {
      let shown = "";
      const showAfter = (frames: number): void => {
        if (frames === 0)
          shown = "Ready";
        else
          requestAnimationFrame(() => showAfter(frames - 1));
      };
      const waited = Wait.until(() => expect(shown).toBe("Ready"), { timeout: 500 });

      hold(700);
      showAfter(3);
      await waited;

      expect(shown).toBe("Ready");
    });

    it("gives the page a frame and a turn after a hold before it gives up, also when its bound has passed by then", async () => {
      let shown = "";
      const waited = Wait.until(() => expect(shown).toBe("Ready"), { timeout: 1 });

      hold(400);
      requestAnimationFrame(() => setTimeout(() => shown = "Ready"));
      await waited;

      expect(shown).toBe("Ready");
    });

    it("says in its failure how long the page was held", async () => {
      const failureOf = (work: Promise<unknown>): Promise<string> => work.then(() => "It passed.", (t: unknown) => t instanceof Error ? t.message : String(t));
      const waited = failureOf(Wait.until(() => {
        throw new Error("Not yet.");
      }, { timeout: 50 }));

      hold(400);
      const lines = (await waited).split("\n");
      const held = Number(/^The page was held for (\d+) ms of this wait\.$/u.exec(lines[1] ?? "")?.[1]);

      expect([lines[0], lines.length]).toEqual(["Not yet.", 2]);
      expect(held).toBeGreaterThanOrEqual(400);
    });

    it("fails with the last error of its check once its bound passes, whether the check answers at once or later", async () => {
      let checks = 0;
      const start = performance.now();

      await expect(Wait.until(() => {
        throw new Error(`Check ${++checks}`);
      }, { timeout: 50 })).rejects.toThrow("Check");
      await expect(Wait.until(() => Promise.reject(new Error("Not yet")), { timeout: 50 })).rejects.toThrow("Not yet");

      expect(checks).toBeGreaterThan(1);
      expect(performance.now() - start).toBeGreaterThanOrEqual(100);
    });

    it("gives what its check gives, at once or later", async () => {
      expect([await Wait.until(() => 3), await Wait.until(() => Promise.resolve(4))]).toEqual([3, 4]);
    });
  });

  describe("typed", () => {
    const words = "The tests are running.";
    let shown: string;
    let typing: ReturnType<typeof setInterval>;

    const type = (until: number): void => {
      shown = "";
      typing = setInterval(() => shown = words.slice(0, Math.min(shown.length + 1, until)), 60);
    };

    afterEach(() => {
      clearInterval(typing);
    });

    it("waits for words that come letter by letter for as long as they grow, also past a second", async () => {
      const start = performance.now();
      type(words.length);

      await Wait.typed(() => shown, words);

      expect(shown).toBe(words);
      expect(performance.now() - start).toBeGreaterThan(1_000);
    });

    it("fails a second after the words stop before their end, and when more follows them", async () => {
      type(7);

      await expect(Wait.typed(() => shown, words)).rejects.toThrow("The tes");
      await expect(Wait.typed(() => `${words} All pass.`, words)).rejects.toThrow("All pass.");
    });
  });

  describe("changed", () => {
    let shown: HTMLElement;

    beforeEach(() => {
      shown = document.createElement("p");
      document.body.append(shown);
    });

    afterEach(() => {
      vi.useRealTimers();
      shown.remove();
    });

    it("takes what the page already shows, and leaves no timer", async () => {
      vi.useFakeTimers();
      shown.textContent = "Ready";

      await Wait.changed(() => expect(shown.textContent).toBe("Ready"));

      expect(vi.getTimerCount()).toBe(0);
    });

    it("waits for a file's read to show its text, also while the page is held for two seconds", async () => {
      const reader = new FileReader();
      reader.onload = () => shown.textContent = String(reader.result);
      reader.readAsText(new File(["Read"], "notes.txt"));

      const waited = Wait.changed(() => expect(shown.textContent).toBe("Read"));
      hold(2_000);
      await waited;

      expect(shown.textContent).toBe("Read");
    });

    it("checks again on a changed attribute, and no more once the check has passed", async () => {
      const check = vi.fn(() => expect(shown.title).toBe("Ready"));
      const waited = Wait.changed(check);

      shown.title = "Ready";
      await waited;
      const checks = check.mock.calls.length;
      shown.title = "Gone";
      await Promise.resolve();

      expect([checks, check.mock.calls.length]).toEqual([2, 2]);
    });

    it("fails with the check's own error when the change never comes, 10 seconds on unless the caller sets another bound", async () => {
      vi.useFakeTimers();

      const waited = expect(Wait.changed(() => expect(shown.textContent).toBe("Ready"))).rejects.toThrow("Ready");
      await vi.advanceTimersByTimeAsync(9_999);
      expect(vi.getTimerCount()).toBe(1);
      await vi.advanceTimersByTimeAsync(1);
      await waited;
      const shorter = expect(Wait.changed(() => expect(shown.textContent).toBe("Soon"), { timeout: 50 })).rejects.toThrow("Soon");
      await vi.advanceTimersByTimeAsync(50);
      await shorter;

      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe("settled", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it("gives the work's value and leaves no timer once the work settles", async () => {
      vi.useFakeTimers();

      expect(await Wait.settled(Promise.resolve(3), "the count")).toBe(3);
      expect(vi.getTimerCount()).toBe(0);
    });

    it("rejects with the work's own error when the work fails first", async () => {
      await expect(Wait.settled(Promise.reject(new Error("The copy failed.")), "the copy's write")).rejects.toThrow("The copy failed.");
    });

    it("rejects naming what it waited for once its bound passes, 10 seconds unless the caller sets another", async () => {
      vi.useFakeTimers();
      const never = new Promise<void>(() => undefined);

      const waited = expect(Wait.settled(never, "the copy's write")).rejects.toThrow("the copy's write did not happen within 10000 ms.");
      await vi.advanceTimersByTimeAsync(10_000);
      await waited;
      const shorter = expect(Wait.settled(never, "the save", { timeout: 50 })).rejects.toThrow("the save did not happen within 50 ms.");
      await vi.advanceTimersByTimeAsync(50);
      await shorter;
    });

    it("names the line that awaited in the stack of its rejection, so two awaits with one text can be told apart", async () => {
      vi.useFakeTimers();
      const never = new Promise<void>(() => undefined);
      const firstAwait = (): Promise<void> => Wait.settled(never, "the copy's write");
      const secondAwait = (): Promise<void> => Wait.settled(never, "the copy's write");

      const stackOf = (work: Promise<void>): Promise<string> => work.then(() => "It didn't reject.", (t: unknown) => t instanceof Error ? t.stack ?? "" : String(t));
      const first = stackOf(firstAwait());
      const second = stackOf(secondAwait());
      await vi.advanceTimersByTimeAsync(10_000);
      const [one, two] = await Promise.all([first, second]);

      expect([one.includes("firstAwait"), one.includes("secondAwait"), two.includes("firstAwait"), two.includes("secondAwait")])
        .toEqual([true, false, false, true]);
    });
  });
});
