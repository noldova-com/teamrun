/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { CheckedPoint, CheckedRun, CheckedRunState, WorkCheck, WorkCheckChanges, WorkCheckState } from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { CheckedCardComponent } from "../../../../src/app/components/checked-card/checked-card.component";
import { CheckNews } from "../../../../src/app/models/check-news";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("CheckedCardComponent", () => {
  const base = new WorkCheck("c1", "m1", "ben", "Ben", "Codex", "Ada", WorkCheckState.Done, SampleData.timestamp);
  const newer = "2026-09-10T09:00:00.000Z";
  const open = new CheckedPoint("The total is lost at zero.", null, "src/cart.ts", 12);
  const answered = new CheckedPoint("The name is cut.", "It is meant to be.", null, null);
  const full = base.with({
    what: "The cart keeps its items.", why: "They were lost on a restart.", files: 2, added: 14, removed: 3, found: 3, points: [open, answered],
    runs: [new CheckedRun("Build passed.", CheckedRunState.Passed, ""), new CheckedRun("The tests failed.", CheckedRunState.Failed,
      `cart.test.ts: ${"x".repeat(300)}`),
      new CheckedRun("Nothing was run.", CheckedRunState.None, "")],
    unsure: ["Should an empty cart stay?"], limits: ["Ben didn't see the text of big.csv."]
  });
  let fixture: ComponentFixture<CheckedCardComponent>;
  let said: string[];

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => (element().textContent ?? "").replaceAll(/\s+/gu, " ");
  const buttons = (): string[] => [...element().querySelectorAll("button")].map(t => t.textContent?.trim() ?? "");
  const press = async (name: string): Promise<void> => {
    Required.of([...element().querySelectorAll("button")].find(t => t.textContent?.trim() === name)).click();
    await fixture.whenStable();
  };
  const words = (): HTMLTextAreaElement | null => element().querySelector("textarea");
  const type = async (value: string): Promise<void> => {
    const field = Required.of(words());
    field.value = value;
    field.dispatchEvent(new Event("input"));
    await fixture.whenStable();
  };
  const newsOf = (...files: readonly string[]): CheckNews => CheckNews.of(new WorkCheckChanges("m1", base.at, files, "k1"));
  const uncomparedOf = (files: readonly string[], ...uncompared: readonly string[]): CheckNews =>
    CheckNews.of(new WorkCheckChanges("m1", base.at, files, "k1", uncompared));
  const showAsync = async (work: WorkCheck, news: CheckNews | null = null): Promise<void> => {
    fixture.componentRef.setInput("work", work);
    fixture.componentRef.setInput("news", news);
    await fixture.whenStable();
  };

  beforeEach(async () => {
    fixture = TestBed.createComponent(CheckedCardComponent);
    fixture.componentRef.setInput("work", base);
    fixture.componentRef.setInput("time", "8:00 AM");
    said = [];
    fixture.componentInstance.accepted.subscribe(() => said.push("accepted"));
    fixture.componentInstance.stopped.subscribe(() => said.push("stopped"));
    fixture.componentInstance.shown.subscribe(() => said.push("shown"));
    fixture.componentInstance.sentBack.subscribe(t => said.push(t));
    fixture.autoDetectChanges();
    await fixture.whenStable();
  });

  it.each([
    { work: base, sentence: "checked it and found no fault." },
    { work: base.with({ found: 1 }), sentence: "checked it. It found 1 fault, and Ada settled it." },
    { work: base.with({ found: 2 }), sentence: "checked it. It found 2 faults, and Ada settled both." },
    { work: base.with({ found: 3 }), sentence: "checked it. It found 3 faults, and Ada settled them all." },
    { work: base.with({ found: 1, points: [open] }), sentence: "checked it. 1 point is open." },
    { work: base.with({ found: 1, points: [answered] }), sentence: "checked it. 1 point is open, and Ada sees it differently." },
    { work: base.with({ found: 2, points: [open, answered] }), sentence: "checked it. 2 points are open." },
    { work: base.with({ found: 3, points: [open, answered] }), sentence: "checked it. 2 points are open, and 1 is settled." },
    { work: base.with({ found: 4, points: [open, answered] }), sentence: "checked it. 2 points are open, and 2 are settled." },
    { work: base.with({ state: WorkCheckState.Running, step: "Reading the change" }), sentence: "Reading the change." },
    { work: base.with({ state: WorkCheckState.Stopped, step: "You stopped it." }), sentence: "didn't finish the check. You stopped it." }
  ])("says $sentence", async ({ work, sentence }) => {
    await showAsync(work);

    expect(text()).toContain(`Ben Codex ${sentence}`);
  });

  it("shows what changed, the points with the answers, the runs, the questions, and what wasn't seen", async () => {
    await showAsync(full);

    for (const part of ["The cart keeps its items.", "They were lost on a restart.", "2 files, 14 lines added, 3 removed", "8:00 AM",
      "The total is lost at zero. src/cart.ts",
      "Ada answered: It is meant to be.", "Build passed.", "The tests failed.", "cart.test.ts", "Nothing was run.", "Not sure: Should an empty cart stay?",
      "Ben didn't see the text of big.csv."])
      expect(text()).toContain(part);
    await showAsync(base.with({ files: 1, added: 1 }));
    expect(text()).toContain("1 file, 1 line added, 0 removed");
  });

  it("keeps an empty line until the files are read, then says what changed, and has none for a check without a result", async () => {
    const line = (): string | undefined => element().querySelector(".since")?.textContent.replace("history", "").replaceAll(/\s+/gu, " ").trim();
    const said: (string | undefined)[] = [];
    for (const news of [null, newsOf(), newsOf("a.ts"), newsOf("a.ts", "b.ts"), CheckNews.unread(base.at), uncomparedOf([], "shared"),
      uncomparedOf([], "shared", "data"), uncomparedOf(["a.ts"], "shared")]) {
      await showAsync(base, news);
      said.push(line());
    }
    for (const state of [WorkCheckState.Running, WorkCheckState.Stopped, WorkCheckState.Failed]) {
      await showAsync(base.with({ state }), newsOf());
      said.push(line());
    }

    expect(said).toEqual(["", "Nothing changed since", "1 file changed since a.ts", "2 files changed since a.ts, b.ts", "The files can't be read now",
      "1 path couldn't be compared shared; later changes there may go undetected",
      "2 paths couldn't be compared shared, data; later changes there may go undetected",
      "1 file changed since, 1 couldn't be compared a.ts; not compared: shared; later changes there may go undetected",
      undefined, undefined, undefined]);
  });

  it("offers Stop while it runs, a plain Accept only for work without anything open and none for an unfinished check, and says each press", async () => {
    await showAsync(base.with({ state: WorkCheckState.Running }));
    expect([buttons(), element().querySelector(".rows")?.getAttribute("aria-live")]).toEqual([["Stop the check", "Show the change"], "polite"]);
    const rows = element().querySelector(".rows");
    await press("Stop the check");

    for (const work of [full,
      base.with({ runs: [new CheckedRun("The tests failed.", CheckedRunState.Failed, "")] })]) {
      await showAsync(work);
      expect(buttons()[0]).toBe("Accept as it is");
    }
    for (const state of [WorkCheckState.Stopped, WorkCheckState.Failed]) {
      await showAsync(base.with({ state }));
      expect(buttons()).toEqual(["Send back", "Show the change"]);
    }
    await showAsync(base);
    expect([buttons(), element().querySelector(".rows") === rows, rows?.getAttribute("aria-live")])
      .toEqual([["Accept", "Send back", "Show the change"], true, "polite"]);
    const accept = Required.of(element().querySelector(".acts button"));
    const looks = [accept.className];
    await showAsync(base, newsOf("a.ts"));
    looks.push(accept.className);
    const line = Required.of(element().querySelector(".since"));
    expect([buttons()[0], looks[0] === looks[1], line.getAttribute("aria-live")]).toEqual(["Accept", false, null]);
    await press("Accept");
    expect(line.getAttribute("aria-live")).toBe("polite");
    await press("Show the change");

    expect(said).toEqual(["stopped", "accepted", "shown"]);
  });

  it("sends the work back with words only, and forgets them on Cancel and Escape", async () => {
    await press("Send back");
    expect([document.activeElement, buttons()]).toEqual([words(), ["Send back", "Cancel"]]);
    await type("  ");
    await press("Send back");
    expect(said).toEqual([]);

    await type("Keep the total.");
    await press("Cancel");
    await press("Send back");
    expect(words()?.value).toBe("");
    await type("Keep it.");
    words()?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await fixture.whenStable();
    expect(words()).toBeNull();

    await press("Send back");
    await type("Keep the name.");
    await press("Send back");
    expect(said).toEqual(["Keep the name."]);
  });

  it.each([
    { what: "ended again", later: base.with({ at: newer }) },
    { what: "is another reply's", later: new WorkCheck("c1", "m2", "ben", "Ben", "Codex", "Ada", WorkCheckState.Done, SampleData.timestamp) }
  ])("keeps the words when the check $what, and sends them only once the person read it", async ({ later }) => {
    await press("Send back");
    await type("Keep the total.");

    await showAsync(later.with({ state: WorkCheckState.Running }));
    expect([words()?.value, buttons()]).toEqual(["Keep the total.", ["Cancel"]]);
    await showAsync(later);
    expect([words()?.value, buttons()]).toEqual(["Keep the total.", ["I've read it", "Cancel"]]);
    expect(element().querySelector("[role='alert']")?.textContent).toBe("The check changed while you wrote. Read it before you send your words back.");

    await press("I've read it");
    expect([document.activeElement, element().querySelector("[role='alert']"), buttons()]).toEqual([words(), null, ["Send back", "Cancel"]]);
    expect(said).toEqual([]);
    await press("Send back");
    expect(said).toEqual(["Keep the total."]);
  });

  it("takes the words from its field alone, not from an input event of something in it", async () => {
    await press("Send back");
    await type("Keep the total.");

    Required.of(words()).appendChild(document.createElement("span")).dispatchEvent(new Event("input", { bubbles: true }));
    await fixture.whenStable();
    await press("Send back");

    expect(said).toEqual(["Keep the total."]);
  });

  it.each(["{Escape}", "{Tab}{Tab}{Enter}"])("goes back to Send back when the person leaves the field with %s", async keys => {
    await press("Send back");
    await Wait.until(() => expect(document.activeElement).toBe(words()));
    await userEvent.keyboard(keys);

    await Wait.until(() => expect(document.activeElement?.textContent?.trim()).toBe("Send back"));
    expect(words()).toBeNull();
  });

  it("keeps the focus on Show the change when the check ends", async () => {
    await showAsync(base.with({ state: WorkCheckState.Running }));
    const show = Required.of([...element().querySelectorAll("button")].at(-1));
    show.focus();
    await showAsync(base);

    expect([document.activeElement, show.textContent?.trim()]).toEqual([show, "Show the change"]);
  });

  it("names a command's output, and shows and reaches every control by keyboard, also in forced colors", async () => {
    await showAsync(full);
    const output = Required.of(element().querySelector(".output"));

    expect([output.getAttribute("role"), output.getAttribute("aria-label")]).toEqual(["group", "What the command said"]);
    expect(await AccessibilityFixture.expectKeyboardAsync(element())).toBeGreaterThan(0);
    expect(await AccessibilityFixture.expectVisibleForcedAsync(element())).toBeGreaterThan(0);
  });

  it("says a problem aloud", async () => {
    fixture.componentRef.setInput("problem", "The reply is still running.");
    await fixture.whenStable();

    expect(element().querySelector("[role='alert']")?.textContent).toBe("The reply is still running.");
  });

  describe.each([ThemeMode.Light, ThemeMode.Dark])("in the %s theme", mode => {
    beforeEach(() => AppearanceFixture.apply(DefaultTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    it.each([15, 20, 48])("moves nothing at %d rem, whatever the files turn out to hold", async width => {
      element().style.width = `${width}rem`;
      const places = (): readonly (readonly number[])[] => [element(), ...element().querySelectorAll(".row, button")].map(t => {
        const { top, left, width: across, height } = t.getBoundingClientRect();
        return [top, left, across, height].map(u => Math.round(u * 10));
      });
      await showAsync(base.with({ what: "The cart keeps its items." }));
      const first = places();
      const line = parseFloat(getComputedStyle(Required.of(element().querySelector(".rows p"))).lineHeight);

      for (const news of [newsOf(), newsOf("a.ts"), newsOf(...Array.from({ length: 40 }, (_, index) => `src/parts/part-${index}.ts`)),
        CheckNews.unread(base.at), uncomparedOf(["src/cart.ts"], "src/shared")]) {
        await showAsync(base.with({ what: "The cart keeps its items." }), news);
        expect(places()).toEqual(first);
      }
      expect(Required.of(element().querySelector(".since p")).getBoundingClientRect().height).toBeCloseTo(line, 0);
      expect([AccessibilityFixture.clipped(element()), AccessibilityFixture.overlapping(element())]).toEqual([[], []]);
    });

    it.each([
      { width: 15, isLater: false }, { width: 15, isLater: true }, { width: 20, isLater: false }, { width: 48, isLater: false }, { width: 48, isLater: true }
    ])("cuts and covers nothing at $width rem, names every control and starts all texts at one edge, later: $isLater", async ({ width, isLater }) => {
      element().style.width = `${width}rem`;
      await showAsync(full, newsOf("a.ts"));
      await press("Send back");
      if (isLater)
        await showAsync(full.with({ at: newer }), newsOf("a.ts"));
      const card = element().getBoundingClientRect();

      expect(element().scrollWidth).toBeLessThanOrEqual(element().clientWidth);
      expect([AccessibilityFixture.clipped(element()), AccessibilityFixture.overlapping(element())]).toEqual([[], []]);
      AccessibilityFixture.expectNamed(element());
      for (const part of element().querySelectorAll("p, pre, button, textarea"))
        expect(part.getBoundingClientRect().right).toBeLessThanOrEqual(card.right + 0.5);
      const starts = [...element().querySelectorAll(".row > p")].map(t => t.getBoundingClientRect().left);
      expect(Math.max(...starts) - Math.min(...starts)).toBeLessThan(0.5);
    });
  });
});
