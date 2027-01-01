/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import type { Page } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { PageCardComponent } from "../../../../../src/app/components/pages/page-card/page-card.component";
import { ChatPages } from "../../../../../src/app/services/pages/chat-pages";
import { PagesClock } from "../../../../../src/app/services/pages/pages-clock";
import { AccessibilityFixture } from "../../../../fixtures/accessibility.fixture";
import { CopiedLine } from "../../../../fixtures/copied-line.fixture";
import { CutTooltip } from "../../../../fixtures/cut-tooltip.fixture";
import { EmulatedMediaFixture } from "../../../../fixtures/emulated-media.fixture";
import { FocusRing } from "../../../../fixtures/focus-ring.fixture";
import { Required } from "../../../../fixtures/required.fixture";
import type { FakeWindowPartContext } from "../../../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../../../fixtures/sample-data.fixture";
import { SamplePages } from "../../../../fixtures/sample-pages.fixture";
import { Wait } from "../../../../fixtures/wait.fixture";

describe("PageCardComponent", () => {
  const now = Date.parse(SampleData.timestamp);
  const options = SamplePages.page("p1", "Onboarding options");
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<PageCardComponent>;
  let ticks: (() => void)[];
  let clockNow: number;
  let editors: WritableSignal<ReadonlyMap<string, string>>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (selector: string): string => element().querySelector(selector)?.textContent?.trim() ?? "";
  const title = (): HTMLButtonElement => Required.of(element().querySelector<HTMLButtonElement>(".title"));
  const meta = (): string => [...element().querySelectorAll<HTMLElement>(".meta")].filter(t => !t.classList.contains("hidden")).map(t => t.textContent?.trim()).join(" · ");
  const box = (selector: string): DOMRect => (element().querySelector(selector) as HTMLElement).getBoundingClientRect();
  const create = async (inputs: { readonly pageId?: string; readonly page?: Page | null; readonly editor?: string; readonly byline?: string } = {}, pages: readonly Page[] = [options]):
    Promise<void> => {
    context = SamplePages.context(pages);
    const clock = { now: (): number => clockNow, every: (_: number, tick: () => void): (() => void) => {
      ticks.push(tick);
      return () => undefined;
    } };
    const editing = new Map<string, string>();
    if (!Object.isUndefined(inputs.editor))
      editing.set(inputs.pageId ?? options.id, inputs.editor);
    editors = signal(editing);
    ChatPages.provide(context, signal(SamplePages.chatId), () => () => undefined, editors, signal(null));
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: PagesClock, useValue: clock }] });
    fixture = TestBed.createComponent(PageCardComponent);
    fixture.componentRef.setInput("chatId", SamplePages.chatId);
    fixture.componentRef.setInput("pageId", inputs.pageId ?? options.id);
    fixture.componentRef.setInput("page", Object.isUndefined(inputs.page) ? options : inputs.page);
    fixture.componentRef.setInput("byline", inputs.byline ?? null);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(ChatPages.of(context).isLoaded(SamplePages.chatId)).toBe(true));
    await fixture.whenStable();
  };

  beforeEach(() => {
    ticks = [];
    clockNow = now;
  });

  afterEach(() => {
    fixture.destroy();
    ChatPages.release(context);
  });

  it("shows a new page on one line, its title as a link that opens its document, then its version, maker and age", async () => {
    await create();

    title().click();

    expect([text(".title"), meta(), title().getAttribute("aria-label"), element().querySelector(".open")])
      .toEqual(["Onboarding options", "v1 · Made by Opus · just now", "Onboarding options, Page · v1 · Made by Opus · just now", null]);
    expect(context.openedDocuments.map(t => [t.name, t.instance, t.title])).toEqual([["teamrun.page", "p1", "Onboarding options"]]);
  });

  it("leaves out a maker or editor the byline above already names, and keeps one that differs", async () => {
    await create({ byline: "Opus" }, [SamplePages.page("p1", "Onboarding options", 2, 0, SamplePages.sol)]);

    const edited = meta();
    fixture.componentRef.setInput("byline", "Sol");
    await fixture.whenStable();

    expect([edited, meta()]).toEqual(["v2 · Edited by Sol · just now", "v2 · Made by Opus · just now"]);
  });

  it("marks its title current while the page is open in a tab, keeps it a link that brings the tab forward, and drops the mark once the tab closes", async () => {
    await create();

    title().click();
    await fixture.whenStable();
    const opened = [title().getAttribute("aria-current"), element().querySelectorAll("button").length];
    title().click();
    for (const listener of context.documentClosedListeners)
      listener("p1");
    await fixture.whenStable();

    expect([opened, title().getAttribute("aria-current"), context.openedDocuments.map(t => t.instance)]).toEqual([["true", 1], null, ["p1", "p1"]]);
  });

  it("shows who is editing the page with its spinner in place of its maker and age", async () => {
    await create({ editor: "Sol" });

    expect([meta(), element().querySelectorAll("nol-spinner").length, title().getAttribute("aria-label")])
      .toEqual(["Sol is editing · v1", 1, "Onboarding options, Sol is editing · v1"]);
  });

  it("ages its meta as minutes pass, in minutes, then hours, then days", async () => {
    await create();
    const ages: string[] = [];

    for (const minutes of [5, 3 * 60, 2 * 24 * 60]) {
      clockNow = now + minutes * 60_000;
      for (const tick of ticks)
        tick();
      await fixture.whenStable();
      ages.push(meta());
    }

    expect(ages).toEqual(["v1 · Made by Opus · 5 min ago", "v1 · Made by Opus · 3 h ago", "v1 · Made by Opus · 2 d ago"]);
  });

  it("names who made the page and who edited it last once it has a later version, and an older card follows the latest", async () => {
    await create({}, [SamplePages.page("p1", "Onboarding options", 2, 0, SamplePages.sol)]);

    expect(meta()).toBe("v2 · Made by Opus · Edited by Sol · just now");
    context.emitModule(SamplePages.updated, SamplePages.page("p1", "Onboarding options, phone", 3, 0, SamplePages.opus).toJson());
    await fixture.whenStable();

    expect([text(".title"), meta()]).toEqual(["Onboarding options, phone", "v3 · Made by Opus · just now"]);
  });

  it("shows who is editing the page on every card for it, with a spinner, while the window names an editor", async () => {
    await create({ editor: "Sol" });
    const other = TestBed.createComponent(PageCardComponent);
    other.componentRef.setInput("chatId", SamplePages.chatId);
    other.componentRef.setInput("pageId", "p1");
    other.autoDetectChanges();
    await other.whenStable();

    expect([meta(), [...(other.nativeElement as HTMLElement).querySelectorAll(".meta")].map(t => t.textContent?.trim()).join(" · "), element().querySelectorAll("nol-spinner").length])
      .toEqual(["Sol is editing · v1", "Sol is editing · v1", 1]);

    editors.set(new Map());
    await fixture.whenStable();
    await other.whenStable();
    expect((other.nativeElement as HTMLElement).querySelector(".title")?.getAttribute("aria-label")).toBe("Onboarding options, Page · v1 · Made by Opus · just now");
    other.destroy();
  });

  it("copies its title and what stands beside it as they are drawn, edited or not, and nothing while its page isn't known", async () => {
    await create({ pageId: "p9", page: null }, [options]);
    const unknown = CopiedLine.copied(fixture).text;
    context.emitModule(SamplePages.shown, SamplePages.page("p9", "Launch checklist", 2, 0, SamplePages.sol).toJson());
    await fixture.whenStable();
    const known = [CopiedLine.copied(fixture), CopiedLine.drawn(fixture)];
    editors.set(new Map([["p9", "Sol"]]));
    await fixture.whenStable();

    expect(unknown).toBe("");
    expect(known[0]).toEqual(known[1]);
    expect(CopiedLine.copied(fixture)).toEqual(CopiedLine.drawn(fixture, "nol-spinner"));
    expect(CopiedLine.copied(fixture)).not.toEqual(known[0]);
  });

  it("finds a running edit's page in the chat's list by its id, and shows nothing until the list has it", async () => {
    await create({ pageId: "p9", page: null, editor: "Sol" });

    expect([element().childElementCount, getComputedStyle(element()).display]).toEqual([0, "none"]);
    context.emitModule(SamplePages.shown, SamplePages.page("p9", "Launch checklist").toJson());
    await fixture.whenStable();

    expect([text(".title"), meta()]).toEqual(["Launch checklist", "Sol is editing · v1"]);
  });

  describe("stepOf", () => {
    const shown = SamplePages.page("p1", "Onboarding options");

    it.each([
      { name: "Codex's own tool name", tool: "teamrun_show_page" },
      { name: "Claude's server-named tool", tool: "mcp__teamrun__teamrun_show_page" },
      { name: "a dotted tool name", tool: "teamrun.teamrun_show_page" }
    ])("reads the page a show step's result gives, by $name", ({ tool }) => {
      expect(PageCardComponent.stepOf({ tool }, "Show a page", JSON.stringify(shown.toJson()))?.page?.toJson()).toEqual(shown.toJson());
    });

    it("reads the page from an MCP content list, and from a step that keeps its result under its first line", () => {
      const content = JSON.stringify([{ type: "text", text: JSON.stringify(shown.toJson()) }]);

      expect([PageCardComponent.stepOf({ tool: "mcp__teamrun__teamrun_edit_page" }, "", content)?.pageId,
        PageCardComponent.stepOf({ tool: "teamrun_show_page", status: "completed" }, `MCP tool teamrun/teamrun_show_page\n${JSON.stringify(shown.toJson())}`, null)?.pageId])
        .toEqual(["p1", "p1"]);
    });

    it("takes a running edit's page id from its input or its arguments, with no page yet", () => {
      expect([PageCardComponent.stepOf({ tool: "teamrun_edit_page", input: { page_id: "p4" } }, "", null),
        PageCardComponent.stepOf({ tool: "teamrun_edit_page", arguments: { page_id: "p5" } }, "MCP tool teamrun/teamrun_edit_page", null)])
        .toEqual([{ pageId: "p4", page: null }, { pageId: "p5", page: null }]);
    });

    it.each([
      { name: "another tool", payload: { tool: "teamrun_list_pages", input: { page_id: "p1" } }, result: JSON.stringify(shown.toJson()) },
      { name: "a tool named like one", payload: { tool: "teamrun_show_pages" }, result: JSON.stringify(shown.toJson()) },
      { name: "another server's tool", payload: { tool: "teamrun_show_page", server: "other" }, result: JSON.stringify(shown.toJson()) },
      { name: "no payload", payload: null, result: JSON.stringify(shown.toJson()) },
      { name: "a failed show", payload: { tool: "teamrun_show_page", input: { page_id: "p1" } }, result: "The page is too large." },
      { name: "an edit with no page id", payload: { tool: "teamrun_edit_page", input: { page_id: " " } }, result: null },
      { name: "a result that isn't a page", payload: { tool: "teamrun_show_page" }, result: "{\"id\":\"p1\"}" }
    ])("finds no card in $name", ({ payload, result }) => {
      expect(PageCardComponent.stepOf(payload, "", result)).toBeNull();
    });
  });

  describe.each([
    { look: "the fixture theme", mode: ThemeMode.Light, forcedColors: "none" },
    { look: "dark", mode: ThemeMode.Dark, forcedColors: "none" },
    { look: "forced colors", mode: ThemeMode.Light, forcedColors: "active" }
  ])("in $look", ({ mode, forcedColors }) => {
    beforeAll(() => EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors));

    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    afterAll(() => EmulatedMediaFixture.resetAsync());

    it("rings its title one border wide when Enter opens the page from the keyboard, and keeps the focus on it", async () => {
      await create();
      title().focus();

      await userEvent.keyboard("{Enter}");
      await fixture.whenStable();

      const unit = FocusRing.borderWidthOf(element());
      const ring = new FocusRing(title());
      expect([document.activeElement === title(), ring.style, ring.width, ring.color])
        .toEqual([true, "solid", (forcedColors === "active" ? 2 : 1) * unit, FocusRing.colorOf(element(), forcedColors === "active" ? "Highlight" : "var(--nol-accent)")]);
      expect(context.openedDocuments.map(t => t.instance)).toEqual(["p1"]);
    });

    it("hides its maker first, then its age, as the row narrows, keeps its version, and cuts the title last with an ellipsis", async () => {
      await create({}, [SamplePages.page("p1", "Onboarding options", 2, 0, SamplePages.sol)]);
      const showsAt = async (width: number, shown: string): Promise<void> => {
        element().style.width = `${width}rem`;
        await Wait.until(() => expect([element().clientWidth, meta()]).toEqual([AppearanceFixture.toPixels(width), shown]));
      };

      await showsAt(40, "v2 · Made by Opus · Edited by Sol · just now");
      await showsAt(15, "v2 · just now");
      await showsAt(11, "v2");
      await showsAt(6, "v2");

      AppearanceFixture.expectTruncates(title());
      expect([element().scrollWidth <= element().clientWidth + 1, title().getAttribute("aria-label")])
        .toEqual([true, "Onboarding options, v2 · Made by Opus · Edited by Sol · just now"]);
    });

    it("keeps its version whole while the page is edited, at 26rem and narrower, shortening who edits it before the title", async () => {
      await create({ editor: "Alexandra Montgomery-Whitfield" });
      const part = (selector: string): HTMLElement => Required.of(element().querySelector<HTMLElement>(selector));
      const isWhole = (shown: HTMLElement): boolean => shown.scrollWidth <= shown.clientWidth && shown.getBoundingClientRect().right <= element().getBoundingClientRect().right + 1;
      const widths: boolean[][] = [];

      for (const width of [26, 8]) {
        element().style.width = `${width}rem`;
        await Wait.until(() => expect([element().clientWidth, meta()]).toEqual([AppearanceFixture.toPixels(width), "Alexandra Montgomery-Whitfield is editing · v1"]));
        widths.push([isWhole(part(".meta.version")), isWhole(title()), part(".meta.editing").scrollWidth > part(".meta.editing").clientWidth]);
      }

      expect([meta(), widths]).toEqual(["Alexandra Montgomery-Whitfield is editing · v1", [[true, true, true], [true, false, true]]]);
      expect([title().getAttribute("aria-label"), CutTooltip.of(part(".meta.editing"))])
        .toEqual(["Onboarding options, Alexandra Montgomery-Whitfield is editing · v1", "Alexandra Montgomery-Whitfield is editing"]);
    });

    it("keeps its maker and age in a wide row of a zoomed part, measuring every part in the same units", async () => {
      await create({}, [SamplePages.page("p1", "Onboarding options", 2, 0, SamplePages.sol)]);
      element().style.zoom = "2";
      element().style.width = "40rem";

      await Wait.until(() => expect(meta()).toBe("v2 · Made by Opus · Edited by Sol · just now"));
      element().style.zoom = String.empty;
    });

    it("stands its icon, title and meta on one line 0.5rem apart, with no border or fill", async () => {
      await create();
      element().style.width = "40rem";
      await fixture.whenStable();

      const gap = AppearanceFixture.measureLook("space-2");
      const style = getComputedStyle(element());
      AppearanceFixture.expectPixels(box(".title").left - box(".glyph").right, gap);
      AppearanceFixture.expectPixels(box(".version").left - box(".title").right, gap);
      for (const part of [".glyph", ".title", ".version"])
        AppearanceFixture.expectPixels(box(part).top + box(part).height / 2, box(".title").top + box(".title").height / 2);
      expect([style.borderTopStyle, style.backgroundColor.endsWith(", 0)")]).toEqual(["none", true]);
    });

    it("keeps its controls reachable and ringed, and fits a 200% zoom", async () => {
      await create();

      expect(await AccessibilityFixture.expectKeyboardAsync(element())).toBe(1);
      await AccessibilityFixture.expectFitsZoomedAsync(element(), () => fixture.whenStable());
    });
  });

  it("names each control for a screen reader, and keeps its title visible and ringed under forced colours", async () => {
    await create();

    expect([AccessibilityFixture.expectNamed(element()) > 0, await AccessibilityFixture.expectVisibleForcedAsync(element())]).toEqual([true, 1]);
  });

  describe.each([ThemeMode.Light, ThemeMode.Dark])("in the fixture theme's %s mode", mode => {
    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    it("sets its title in the link colour at the emphasis weight, its icon in the icon colour, and its meta in the muted colour", async () => {
      await create();
      const color = (part: string): string => getComputedStyle(element().querySelector(part) as HTMLElement).color;

      expect([color(".title"), getComputedStyle(title()).fontWeight, color(".glyph"), color(".version")]).toEqual([
        AppearanceFixture.readColor(FixtureTheme.theme, mode, "link"), "500",
        AppearanceFixture.readColor(FixtureTheme.theme, mode, "icon-color"), AppearanceFixture.readColor(FixtureTheme.theme, mode, "text-muted")]);
    });
  });
});
