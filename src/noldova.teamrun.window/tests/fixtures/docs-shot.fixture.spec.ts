/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { page, userEvent } from "vitest/browser";

import { DocsShot } from "./docs-shot.fixture";
import { HistoryView } from "./history-view.fixture";
import { PaintedPixels } from "./painted-pixels.fixture";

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

class EarlyFrame {
  public static drawBeforeTheWindowGrows(): void {
    const resizeAsync = page.viewport.bind(page);
    vi.spyOn(page, "viewport").mockImplementation(async (width, height) => {
      window.parent.document.body.style.setProperty("--viewport-width", `${width}px`);
      window.parent.document.body.style.setProperty("--viewport-height", `${height}px`);
      await HistoryView.renderedFrameAsync();
      await HistoryView.renderedFrameAsync();
      expect([window.innerWidth, window.innerHeight], "the test frame's size before the window's").toEqual([width, height]);
      await resizeAsync(width, height);
    });
  }
}

class FixedPlaceCase {
  public readonly end: string;
  public readonly shot: string;
  public readonly windowWidth: number;
  public readonly place: string;

  public constructor(end: string, shot: string, windowWidth: number, place: string) {
    this.end = end;
    this.shot = shot;
    this.windowWidth = windowWidth;
    this.place = place;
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

  describe("takeAsync's window", () => {
    const { innerWidth: viewportWidth, innerHeight: viewportHeight } = window;
    let view: HTMLElement;

    beforeEach(() => {
      AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
      view = document.createElement("div");
      const mark = document.createElement("div");
      mark.style.cssText = "width: 20px; height: 20px; background: rgb(200, 30, 30)";
      view.append(mark);
      document.body.append(view);
    });

    afterEach(async () => {
      vi.restoreAllMocks();
      view.remove();
      AppearanceFixture.reset();
      await page.viewport(viewportWidth, viewportHeight);
    });

    it.each([
      new FixedPlaceCase("in the doubled window", "permissions-menu", 1280, "left: 420px; top: 200px; width: 440px; height: 400px"),
      new FixedPlaceCase("further down than that window", "permissions-menu", 1280, "left: 20px; top: 20px; width: 200px; height: 1500px"),
      new FixedPlaceCase("further right than that window", "wide-view", 400, "left: 100px; top: 20px; width: 736px; height: 100px")
    ])("paints all of what has a fixed place and ends $end, also when a frame is drawn before the window grows", async ({ shot, windowWidth, place }) => {
      await page.viewport(windowWidth, 800);
      view.style.cssText = `position: fixed; display: flex; align-items: end; justify-content: end; ${place}`;
      await HistoryView.renderedFrameAsync();
      EarlyFrame.drawBeforeTheWindowGrows();
      const pictures = vi.spyOn(page, "screenshot");

      await DocsShot.takeAsync(shot, view);

      const taken = await Promise.all(pictures.mock.results.map(t => t.value));
      expect(await Promise.all(taken.map(t => PaintedPixels.nearEndAsync(String(t))))).toEqual([[200, 30, 30], [200, 30, 30]]);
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

    it("widens the view also when frames come so slowly that the layouts it goes through take longer than a second", async () => {
      const observer = new ResizeObserver(() => {
        framed.style.marginInline = view.clientWidth > 400 ? "30px" : "10px";
      });
      observer.observe(view);
      let slowLooks = 3;
      const frameAsync = HistoryView.renderedFrameAsync.bind(HistoryView);
      vi.spyOn(HistoryView, "renderedFrameAsync").mockImplementation(async () => {
        for (let left = slowLooks > 0 ? 40 : 1; left > 0; left--)
          await frameAsync();
        slowLooks--;
      });

      await DocsShot.takeAsync("late-layout", framed);
      observer.disconnect();

      expect(pictures.sizes).toEqual(["1472x100", "1472x100"]);
    });

    it("fails for a width that can't be reached, naming each width it saw and the number of frames", async () => {
      framed.style.maxWidth = "300px";
      vi.spyOn(HistoryView, "renderedFrameAsync").mockResolvedValue();

      await expect(DocsShot.takeAsync("capped-view", framed)).rejects.toThrow(
        "capped-view's width; what has a size of its own is named with its reason in own-size-shots.json: expected 1472, but 62 drawn frames showed 360, 600 (61 frames).");
      expect(pictures.sizes).toEqual([]);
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

    it("leaves nothing in the page when a list row's picture fails", async () => {
      framed.className = "nol-virtual-list-row";
      framed.textContent = "Reads the file.";
      vi.spyOn(page, "screenshot").mockRejectedValue(new Error("No picture."));
      const before = document.documentElement.childElementCount;

      await expect(DocsShot.takeAsync("wide-view", framed)).rejects.toThrow("No picture.");

      expect(document.documentElement.childElementCount).toBe(before);
    });

    it("gives text that touches an edge the space a chat's row has around it, and leaves a card and text with space as they are", async () => {
      const text = document.createElement("p");
      text.textContent = "Permission mode";
      text.style.margin = "0";
      framed.append(text);
      const range = document.createRange();
      range.selectNodeContents(text);
      const takeAsync = async (style: string): Promise<readonly number[]> => {
        framed.style.cssText = `box-sizing: border-box; width: 180px; ${style}`;
        await DocsShot.takeAsync("permissions-menu", framed);
        const box = framed.getBoundingClientRect();
        const drawn = range.getBoundingClientRect();
        return [(drawn.left - box.left) / 2, (drawn.top - box.top) / 2];
      };

      const [left = 0, top = 0] = await takeAsync("padding: 0");
      expect([left, Math.abs(top - 12) <= 1]).toEqual([12, true]);
      const [kept = 0, given = 0] = await takeAsync("padding: 2px 8px");
      expect([kept, Math.abs(given - 12) <= 1]).toEqual([8, true]);

      await takeAsync("padding: 0; border: 1px solid");
      expect(framed.style.padding).toBe("0px");
      await takeAsync("padding: 8px");
      expect(framed.style.padding).toBe("8px");
    });

    it("gives a chat's rows that space too, above the first row and under the last one it draws, and leaves the rows between them as they are", async () => {
      const rows = ["Reads the file.", "Runs the tests.", "Is done.", "Waits outside."].map(t => {
        const row = document.createElement("div");
        row.className = "nol-virtual-list-row";
        row.textContent = t;
        const slot = document.createElement("div");
        slot.className = "nol-virtual-list-slot";
        slot.style.paddingInline = "20px";
        slot.append(row);
        return row;
      });
      rows[3]?.parentElement?.classList.add("nol-virtual-list-slot-outside");
      framed.className = "nol-virtual-list-rows";
      framed.style.height = "auto";
      framed.append(...rows.map(t => t.parentElement ?? t));
      rows[3]?.parentElement?.style.setProperty("display", "none");

      await DocsShot.takeAsync("wide-view", framed);

      const paddings = rows.map(t => [t.style.paddingTop, t.style.paddingBottom].map(u => Math.abs(Number.parseFloat(u) - 12) <= 2));
      expect(paddings).toEqual([[true, false], [false, false], [false, true], [false, false]]);
      expect(framed.style.padding).toBe("");
    });

    it("gives a field under such text the same space at the other edges, so it doesn't touch them either", async () => {
      const text = document.createElement("p");
      text.textContent = "Permission mode";
      text.style.margin = "0";
      const field = document.createElement("div");
      field.style.cssText = "height: 20px; border: 1px solid";
      framed.style.cssText = "box-sizing: border-box; width: 180px";
      framed.append(text, field);

      await DocsShot.takeAsync("permissions-menu", framed);

      expect([framed.style.paddingLeft, framed.style.paddingTop, framed.style.paddingRight, framed.style.paddingBottom]).toEqual(["12px", "12px", "12px", "12px"]);
    });

    it("gives space again when the text wraps anew in the room the first space leaves, so no later line touches the other edge", async () => {
      const words = ["width: 20px", "width: 150px; text-align: end", "width: 18px; text-align: end"].map(t => {
        const word = document.createElement("span");
        word.textContent = "-";
        word.style.cssText = `display: inline-block; font-size: 12px; ${t}`;
        return word;
      });
      framed.style.cssText = "box-sizing: border-box; width: 180px; font-size: 0";
      framed.append(...words);

      await DocsShot.takeAsync("permissions-menu", framed);

      const { right } = framed.getBoundingClientRect();
      expect(words.map(t => right - t.getBoundingClientRect().right >= 24)).toEqual([true, true, true]);
    });

    it("draws a chat, also one that shows only a work line, on the chat's own background, so a row that keeps its place has the same one as what is around it", async () => {
      const row = document.createElement("div");
      row.className = "nol-virtual-list-row";
      const history = document.createElement("nol-teamrun-history");
      history.append(row);
      framed.append(history);

      await DocsShot.takeAsync("wide-view", framed);
      const around = view.style.backgroundColor;
      view.style.backgroundColor = "";
      history.remove();
      await DocsShot.takeAsync("wide-view", framed);
      const alone = view.style.backgroundColor;
      framed.append(document.createElement("nol-teamrun-work-line"));
      await DocsShot.takeAsync("wide-view", framed);

      expect([around, alone, view.style.backgroundColor]).toEqual(["var(--nol-panel)", "", "var(--nol-panel)"]);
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
