/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { page, userEvent } from "vitest/browser";

import { DocsShot } from "./docs-shot.fixture";

describe("DocsShot", () => {
  describe("scrollToAsync", () => {
    let view: HTMLElement;

    beforeEach(() => {
      view = document.createElement("div");
      view.style.cssText = "width: 80px; height: 40px; overflow: auto";
      document.body.append(view);
    });

    afterEach(() => {
      view.remove();
    });

    it("scrolls again when the list grows after the first scroll, until its button to the latest message is gone", async () => {
      const list = document.createElement("div");
      list.style.height = "100px";
      const jump = document.createElement("button");
      jump.className = "nol-virtual-list-jump-shown";
      view.append(list, jump);
      view.addEventListener("scroll", () => {
        if (list.style.height === "100px")
          list.style.height = "400px";
        else
          jump.remove();
      });

      await DocsShot.scrollToAsync(list);

      expect([jump.isConnected, Math.round(list.getBoundingClientRect().bottom - view.getBoundingClientRect().bottom)]).toEqual([false, 0]);
    });
  });

  describe("stillAsync", () => {
    let mark: HTMLElement;

    beforeEach(() => {
      mark = document.createElement("div");
      mark.style.cssText = "width: 40px; height: 20px; background: rgb(200, 30, 30)";
      document.body.append(mark);
    });

    afterEach(() => {
      mark.remove();
    });

    it("takes an endless animation off its mark, so two shots of it taken at different frames are the same", async () => {
      const pulse = mark.animate({ opacity: [1, 0.25, 1] }, { duration: 1_600, iterations: Number.POSITIVE_INFINITY });
      pulse.currentTime = 400;
      const moving = await page.screenshot({ element: mark, save: false });

      await DocsShot.stillAsync();
      const first = await page.screenshot({ element: mark, save: false });
      pulse.play();
      pulse.currentTime = 700;
      await DocsShot.stillAsync();
      const second = await page.screenshot({ element: mark, save: false });

      expect([pulse.playState, getComputedStyle(mark).opacity]).toEqual(["idle", "1"]);
      expect(second === first, "two still shots are the same").toBe(true);
      expect(moving === first, "a shot of the moving mark is the same").toBe(false);
    });

    it("lets an animation that ends run to its end, so what fades in shows whole", async () => {
      const fade = mark.animate({ opacity: [0, 1] }, { duration: 120, fill: "forwards" });

      await DocsShot.stillAsync();

      expect([fade.playState, getComputedStyle(mark).opacity]).toEqual(["finished", "1"]);
    });

    it("moves the pointer off the page, so nothing shows as pointed at", async () => {
      await userEvent.hover(mark);
      const before = mark.matches(":hover");

      await DocsShot.stillAsync();

      expect([before, mark.matches(":hover")]).toEqual([true, false]);
    });

    it("goes on when an animation it waits for is cancelled", async () => {
      const fade = mark.animate({ opacity: [0, 1] }, { duration: 60_000 });

      const still = DocsShot.stillAsync();
      fade.cancel();
      await still;

      expect(fade.playState).toBe("idle");
    });
  });
});
