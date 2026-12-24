/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { page, userEvent } from "vitest/browser";

import { DocsShot } from "./docs-shot.fixture";

class AwaitedAnimation {
  public static readAsync(animation: Animation): Promise<void> {
    const finished = animation.finished;
    return new Promise(resolve => Object.defineProperty(animation, "finished", { get: () => {
      resolve();
      return finished;
    } }));
  }
}

class FramedPictures {
  public readonly sizes: string[] = [];

  public constructor() {
    vi.spyOn(page, "screenshot").mockImplementation(options => {
      const box = Object.isUndefined(options) || !(options.element instanceof HTMLElement) ? new DOMRect() : options.element.getBoundingClientRect();
      this.sizes.push(`${Math.round(box.width)}x${Math.round(box.height)}`);
      return Promise.resolve("picture");
    });
  }
}

describe("DocsShot", () => {
  describe("takeAsync", () => {
    let view: HTMLElement;

    beforeEach(() => {
      view = document.createElement("div");
      view.style.cssText = "width: 80px; height: 40px; overflow: auto";
      document.body.append(view);
    });

    afterEach(() => {
      vi.restoreAllMocks();
      view.remove();
      AppearanceFixture.reset();
    });

    it("goes to the list's end by its button to the latest message right before each look's picture, so a list that grew since shows its end without the button or a focus ring", async () => {
      view.tabIndex = 0;
      const list = document.createElement("div");
      list.style.height = "100px";
      const jump = document.createElement("button");
      view.append(list, jump);
      jump.addEventListener("click", () => {
        view.scrollTop = view.scrollHeight;
        view.focus();
        jump.classList.remove("nol-virtual-list-jump-shown");
      });
      const growths: string[] = [];
      const fade = list.animate({ opacity: [0, 1] }, { duration: 1, fill: "forwards" });
      await fade.finished;
      Object.defineProperty(fade, "finished", { get: () => {
        list.style.height = `${list.offsetHeight + 300}px`;
        jump.className = "nol-virtual-list-jump-shown";
        growths.push(getComputedStyle(document.documentElement).colorScheme);
        return Promise.resolve(fade);
      } });

      await DocsShot.takeAsync("late-growth", view, true);

      expect(growths).toEqual(["light", "dark"]);
      expect([jump.className, Math.round(view.scrollHeight - view.scrollTop - view.clientHeight)]).toEqual(["", 0]);
      expect(document.activeElement).toBe(document.body);
    });

    it("gives the focus back to the control that had it when the button to the latest message takes it, so its picture still shows that control's focus", async () => {
      view.tabIndex = 0;
      const control = document.createElement("button");
      const jump = document.createElement("button");
      jump.className = "nol-virtual-list-jump-shown";
      view.append(control, jump);
      jump.addEventListener("click", () => {
        view.focus();
        jump.classList.remove("nol-virtual-list-jump-shown");
      });
      control.focus();

      await DocsShot.takeAsync("kept-focus", view, true);

      expect([jump.className, document.activeElement]).toEqual(["", control]);
    });

    it.each(["light", "dark"])("checks what each look shows once it is drawn, and stops before the picture of the one that fails, when only the %s one does", async failing => {
      const list = document.createElement("div");
      list.style.height = "100px";
      const jump = document.createElement("button");
      jump.className = "nol-virtual-list-jump-shown";
      view.append(list, jump);
      jump.addEventListener("click", () => jump.classList.remove("nol-virtual-list-jump-shown"));
      const checked: string[] = [];
      const pictures = vi.spyOn(page, "screenshot");

      await expect(DocsShot.takeAsync("checked-look", view, true, () => {
        const look = getComputedStyle(document.documentElement).colorScheme;
        checked.push(`${look}${jump.className}`);
        return look === failing ? Promise.reject(new Error(`cut in ${look}`)) : Promise.resolve();
      })).rejects.toThrow(`cut in ${failing}`);

      expect(checked).toEqual(failing === "light" ? ["light"] : ["light", "dark"]);
      expect(pictures).toHaveBeenCalledTimes(failing === "light" ? 0 : 1);
    });
  });

  describe("takeAsync's frame", () => {
    let view: HTMLElement;
    let framed: HTMLElement;
    let pictures: FramedPictures;

    beforeEach(() => {
      view = document.createElement("div");
      view.style.cssText = "width: 200px; zoom: 2";
      framed = document.createElement("div");
      framed.style.cssText = "margin: 0 10px; height: 50px";
      view.append(framed);
      document.body.append(view);
      pictures = new FramedPictures();
    });

    afterEach(() => {
      vi.restoreAllMocks();
      view.remove();
      AppearanceFixture.reset();
    });

    it("widens the view until what it frames is as wide as the page's text column, and gives the window its size back", async () => {
      const { innerWidth, innerHeight } = window;

      await DocsShot.takeAsync("wide-view", framed);

      expect(pictures.sizes).toEqual(["1472x100", "1472x100"]);
      expect([window.innerWidth, window.innerHeight]).toEqual([innerWidth, innerHeight]);
    });

    it("makes the window as tall as what it frames, so no picture is cut off, and gives it its height back", async () => {
      framed.style.height = "2000px";
      const { innerHeight } = window;
      const heights: number[] = [];

      await DocsShot.takeAsync("tall-view", framed, false, () => {
        heights.push(window.innerHeight - framed.getBoundingClientRect().bottom);
        return Promise.resolve();
      });

      expect(heights.map(t => t >= 0)).toEqual([true, true]);
      expect(pictures.sizes).toEqual(["1472x4000", "1472x4000"]);
      expect(window.innerHeight).toBe(innerHeight);
    });

    it("goes on widening when the view answers a new width with a layout of its own", async () => {
      const observer = new ResizeObserver(() => {
        framed.style.marginInline = view.clientWidth > 400 ? "30px" : "10px";
      });
      observer.observe(view);

      await DocsShot.takeAsync("late-layout", framed);
      observer.disconnect();

      expect(pictures.sizes).toEqual(["1472x100", "1472x100"]);
    });

    it("leaves what has a reason for a size of its own as wide as it is", async () => {
      await DocsShot.takeAsync("permissions-menu", framed);

      expect(pictures.sizes).toEqual(["360x100", "360x100"]);
    });

    it("ends a list row's picture as far under what the row shows as it starts above it, and leaves nothing in the page", async () => {
      framed.className = "nol-virtual-list-row";
      const line = document.createElement("div");
      line.textContent = "1 message from Bob";
      line.style.cssText = "margin-top: 10px; height: 12px";
      const hidden = document.createElement("button");
      hidden.textContent = "Copy";
      hidden.style.opacity = "0";
      framed.style.display = "flow-root";
      framed.append(line, hidden);
      const count = document.querySelectorAll("*").length;

      await DocsShot.takeAsync("one-line", framed);

      expect(pictures.sizes).toEqual(["1472x64", "1472x64"]);
      expect(document.querySelectorAll("*")).toHaveLength(count);
    });

    it("draws what has no scale of its own at the double scale the docs show it at, and takes that scale off again", async () => {
      view.style.zoom = "";
      const { innerWidth, innerHeight } = window;

      await DocsShot.takeAsync("permissions-menu", framed);
      await DocsShot.takeAsync("wide-view", framed);

      expect(pictures.sizes).toEqual(["360x100", "360x100", "1472x100", "1472x100"]);
      expect([document.body.style.zoom, window.innerWidth, window.innerHeight]).toEqual(["", innerWidth, innerHeight]);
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
      pulse.pause();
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
      const fade = mark.animate({ opacity: [0, 1] }, { duration: 60_000, fill: "forwards" });
      const read = AwaitedAnimation.readAsync(fade);

      const still = DocsShot.stillAsync();
      await Promise.race([read, still]);
      fade.finish();
      await still;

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
      const read = AwaitedAnimation.readAsync(fade);

      const still = DocsShot.stillAsync();
      await Promise.race([read, still]);
      fade.cancel();
      await still;

      expect(fade.playState).toBe("idle");
    });
  });
});
