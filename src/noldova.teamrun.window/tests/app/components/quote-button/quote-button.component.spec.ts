/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { QuoteButtonComponent } from "../../../../src/app/components/quote-button/quote-button.component";
import { CommandTargetsService } from "../../../../src/app/services/command-targets.service";
import { Resources } from "../../../../src/resources";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { RecordingWindowPartContext } from "../../../fixtures/recording-window-part-context.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SelectionOutsideCase } from "../../../fixtures/selection-outside-case.fixture";
import { ThemeCase } from "../../../fixtures/theme-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("QuoteButtonComponent", () => {
  let context: RecordingWindowPartContext;
  let area: HTMLElement;
  let outside: HTMLElement;
  let quoted: string[];
  let fixture: ComponentFixture<QuoteButtonComponent>;

  const button = (): HTMLButtonElement | null => area.querySelector("button");
  const text = (selector: string): Node => Required.of(Required.of(document.querySelector(selector)).firstChild);
  const select = (start: string, from: number, end: string, to: number): void => document.getSelection()?.setBaseAndExtent(text(start), from, text(end), to);
  const press = (name: string): boolean => document.body.dispatchEvent(new PointerEvent(name, { bubbles: true }));
  const appears = (): Promise<void> => Wait.until(() => expect(button()).not.toBeNull());
  const leaves = (): Promise<void> => Wait.until(() => expect(button()).toBeNull());

  beforeEach(async () => {
    AppearanceFixture.apply(FixtureTheme.theme);
    context = new RecordingWindowPartContext();
    quoted = [];
    CommandTargetsService.of(context).provideComposer("c1", () => undefined, () => false, () => undefined, () => false, t => quoted.push(t));
    area = document.body.appendChild(document.createElement("div"));
    area.style.cssText = "position: relative; width: 400px; font: 16px/20px monospace";
    area.innerHTML = '<div id="list" style="height: 120px; overflow: auto"><div class="nol-message-content" id="first">Ship it today.</div><div id="time">10:42</div>'
      + '<div class="nol-message-content" id="second">Then rest.</div><div style="height: 600px"></div></div>';
    outside = document.body.appendChild(document.createElement("div"));
    outside.innerHTML = '<p id="outside">Another panel</p>';
    TestBed.configureTestingModule({ imports: [QuoteButtonComponent], providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    fixture = TestBed.createComponent(QuoteButtonComponent);
    fixture.componentRef.setInput("area", area);
    fixture.componentRef.setInput("conversationId", "c1");
    area.append(fixture.nativeElement as HTMLElement);
    fixture.autoDetectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    document.getSelection()?.removeAllRanges();
    fixture.destroy();
    area.remove();
    outside.remove();
    AppearanceFixture.reset();
  });

  it("appears under the text selected in a message, inside the messages' area, and leaves with the selection", async () => {
    select("#first", 0, "#first", 4);
    await appears();
    const place = Required.of(button()).getBoundingClientRect();
    const bounds = area.getBoundingClientRect();
    const line = Required.of(document.querySelector("#first")).getBoundingClientRect();

    expect(Required.of(button()).textContent?.trim().endsWith(Resources.quoteLabel)).toBe(true);
    expect([place.left >= bounds.left, place.right <= bounds.right, place.top >= line.bottom - 1, place.bottom <= bounds.bottom]).toEqual([true, true, true, true]);
    document.getSelection()?.collapseToStart();
    await leaves();
  });

  describe.each([
    new ThemeCase("light", ThemeMode.Light, "none"),
    new ThemeCase("dark", ThemeMode.Dark, "none"),
    new ThemeCase("forced colors", ThemeMode.Dark, "active")
  ])("in $look", ({ mode, forcedColors }) => {
    beforeAll(() => EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors));

    beforeEach(() => AppearanceFixture.apply(DefaultTheme.theme, mode));

    afterAll(() => EmulatedMediaFixture.resetAsync());

    it.each(["Rest", "Hover", "Focus"])("lets no text show through its label, state %s", async state => {
      select("#first", 0, "#first", 4);
      await appears();
      const pressed = Required.of(button());
      const surface = Required.of(pressed.parentElement);
      pressed.dataset["nolState"] = state;
      const [front, back] = [pressed, surface].map(t => t.getBoundingClientRect().toJSON());

      expect(getComputedStyle(surface).backgroundColor).toMatch(/^rgb\(/);
      expect(back).toEqual(front);
    });
  });

  it.each([Resources.pointerUpEvent, Resources.pointerCancelEvent])("waits for the pointer's %s while text is being selected", async released => {
    press(Resources.pointerDownEvent);
    const heard = new Promise<void>(resolve => document.addEventListener(Resources.selectionChangeEvent, () => resolve(), { once: true }));
    select("#first", 0, "#first", 4);
    await heard;
    await fixture.whenStable();
    const during = button();
    press(released);
    await appears();

    expect(during).toBeNull();
  });

  it.each([
    new SelectionOutsideCase("outside the messages", "#outside", "#outside"),
    new SelectionOutsideCase("on a line between two messages", "#time", "#time"),
    new SelectionOutsideCase("from a message into another panel", "#second", "#outside")
  ])("stays away for text selected $place", async ({ start, end }) => {
    select("#first", 0, "#first", 4);
    await appears();
    select(start, 0, end, 3);

    await leaves();
  });

  it("leaves while the selected line is scrolled out of the messages' area, and comes back with it", async () => {
    const list = Required.of(document.querySelector("#list"));
    select("#first", 0, "#first", 4);
    await appears();
    list.scrollTop = 300;
    await leaves();
    list.scrollTop = 0;

    await appears();
  });

  it("makes room for the menu of a right click, also when the pointer is released after it opened, and comes back with the next press", async () => {
    select("#first", 0, "#first", 4);
    await appears();
    press(Resources.pointerDownEvent);
    document.body.dispatchEvent(new MouseEvent(Resources.contextMenuEvent, { bubbles: true }));
    press(Resources.pointerUpEvent);
    await leaves();
    press(Resources.pointerDownEvent);
    press(Resources.pointerUpEvent);

    await appears();
  });

  it("quotes the text selected over two messages into its chat, and its press doesn't clear the selection", async () => {
    select("#first", 5, "#second", 4);
    await appears();
    const isCleared = Required.of(button()).dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    Required.of(button()).click();

    expect(isCleared).toBe(false);
    expect([quoted.length, quoted[0]?.startsWith("it today."), quoted[0]?.endsWith("Then")]).toEqual([1, true, true]);
  });

  it.each([["What the **list** holds", ["What the **list** holds"]], ["", []]])("quotes what the messages' list answers a copy with, '%s', instead of the page's text", async (answer, expected) => {
    area.addEventListener("copy", event => {
      event.clipboardData?.setData(Resources.copiedMarkdownType, answer);
      event.preventDefault();
    });
    select("#first", 5, "#second", 4);
    await appears();
    Required.of(button()).click();

    expect(quoted).toEqual(expected);
  });

  it("quotes nothing when the selection is gone by the press", async () => {
    select("#first", 0, "#first", 4);
    await appears();
    const pressed = Required.of(button());
    document.getSelection()?.removeAllRanges();
    pressed.click();

    expect(quoted).toEqual([]);
  });
});
