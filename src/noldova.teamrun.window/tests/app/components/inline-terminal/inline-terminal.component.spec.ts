/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TerminalRunBusy, TerminalRunNotTypedException, TerminalRunOutcome } from "@noldova/terminal.window";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { CommandTargetsService } from "../../../../src/app/services/command-targets.service";
import { Resources } from "../../../../src/resources";
import { FakeRunStarter } from "../../../fixtures/fake-inline-terminals.fixture";
import { InlineTerminalPart } from "../../../fixtures/inline-terminal-part.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("InlineTerminalComponent", () => {
  let part: InlineTerminalPart;

  afterEach(async () => {
    await part.releaseAsync();
  });

  it("takes no room and asks nothing at a block where the chat's terminal hasn't run", async () => {
    part = await InlineTerminalPart.createAsync([]);

    expect([part.live.childElementCount, getComputedStyle(part.live).display, part.root.querySelector(".busy, .output"), part.root.getBoundingClientRect().height])
      .toEqual([0, "none", null, 0]);
  });

  it("holds the chat's terminal at the block it ran from, at the terminal's height inside its edge", async () => {
    part = await InlineTerminalPart.createAsync(["session-1"]);

    await part.runAsync(0);
    await Wait.until(() => expect(part.live.firstElementChild).not.toBeNull());
    const terminal = part.fakes.opened[0]?.element;
    terminal?.style.setProperty("height", "48px");
    const style = getComputedStyle(part.live);

    expect([part.fakes.opened.map(t => t.sessionId), part.live.firstElementChild === terminal]).toEqual([["session-1"], true]);
    AppearanceFixture.expectPixels(part.root.getBoundingClientRect().height, 48 + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth));
  });

  it("gives the chat's terminal the code block's look: its fill, an edge and the card's corners, and the code's text colour", async () => {
    part = await InlineTerminalPart.createAsync(["session-1"]);

    await part.runAsync(0);
    await Wait.until(() => expect(part.live.firstElementChild).not.toBeNull());
    const style = getComputedStyle(part.live);
    const probe = part.root.appendChild(document.createElement("span"));
    probe.style.setProperty("background-color", "var(--nol-code)");
    probe.style.setProperty("border", "var(--nol-border-width) solid var(--nol-card-border)");
    probe.style.setProperty("border-radius", "var(--nol-radius-medium)");
    probe.style.setProperty("--nol-terminal-foreground", "var(--nol-text)");
    probe.style.setProperty("--nol-content-padding-inline", "calc(0.875rem * var(--nol-type-scale))");
    const expected = getComputedStyle(probe);
    const looks = [style, expected].map(t => [t.backgroundColor, t.borderTopLeftRadius, t.borderTopStyle, t.borderTopWidth, t.borderTopColor,
      t.getPropertyValue("--nol-terminal-foreground"), t.getPropertyValue("--nol-content-padding-inline")]);

    expect([looks[0], style.overflow, style.boxSizing]).toEqual([looks[1], "hidden", "border-box"]);
    probe.remove();
  });

  it("gives the terminal up when it runs from another block", async () => {
    part = await InlineTerminalPart.createAsync(["session-1", "session-1"]);
    await part.runAsync(0);
    await Wait.until(() => expect(part.live.firstElementChild).not.toBeNull());

    await part.runAsync(1);
    await Wait.until(() => expect(part.live.childElementCount).toBe(0));

    expect(part.fakes.opened.length).toBe(1);
  });

  it("asks at its block while the terminal is busy, the question on its own row above Stop and New terminal, and Stop interrupts and runs", async () => {
    part = await InlineTerminalPart.createAsync(["session-1", new TerminalRunNotTypedException("session-1", TerminalRunOutcome.Busy), "session-1"]);
    await part.runAsync(0);
    await part.runAsync(0);
    await Wait.until(() => expect(part.root.querySelector(".busy")).not.toBeNull());
    const busy = part.one(".busy");
    const question = part.one(".busy-text").getBoundingClientRect();
    const stop = part.one(".busy-stop").getBoundingClientRect();
    const fresh = part.one(".busy-new").getBoundingClientRect();
    const asked = [busy.getAttribute("role"), busy.getAttribute("aria-label"), PartReads.text(busy, ".busy-text"), question.bottom <= stop.top, stop.right <= fresh.left];
    AppearanceFixture.expectPixels(stop.top, fresh.top);
    AppearanceFixture.expectPixels(question.left, stop.left);

    part.one(".busy-stop").click();
    await Wait.until(() => expect(part.root.querySelector(".busy")).toBeNull());

    expect([asked, part.starter.runs.at(-1)?.[5]]).toEqual([["group", Resources.shellRunBusy, Resources.shellRunBusy, true, true], TerminalRunBusy.Interrupt]);
  });

  it("takes Ctrl+` inside the terminal to the chat's message box, out of the terminal's reach, and leaves other keys alone", async () => {
    part = await InlineTerminalPart.createAsync(["session-1"]);
    const focused: string[] = [];
    const reached: string[] = [];
    const removeComposer = CommandTargetsService.of(part.context).provideComposer("c1", () => focused.push("c1"));
    await part.runAsync(0);
    await Wait.until(() => expect(part.live.firstElementChild).not.toBeNull());
    Required.of(part.live.firstElementChild).addEventListener("keydown", event => reached.push(event instanceof KeyboardEvent ? event.code : event.type));

    const passed = [part.press({ ctrlKey: true }), part.press({ ctrlKey: true, shiftKey: true }), part.press({}), part.press({ ctrlKey: true, altKey: true }),
      part.press({ ctrlKey: true, metaKey: true }), part.press({ ctrlKey: true, key: "a", code: "KeyA" })];
    removeComposer();

    expect([passed, focused, reached]).toEqual([[false, true, true, true, true, true], ["c1"], ["Backquote", "Backquote", "Backquote", "Backquote", "KeyA"]]);
  });

  it("lets the terminal go and leaves Ctrl+` alone once its block is gone", async () => {
    part = await InlineTerminalPart.createAsync(["session-1"]);
    const focused: string[] = [];
    const removeComposer = CommandTargetsService.of(part.context).provideComposer("c1", () => focused.push("c1"));
    await part.runAsync(0);
    await Wait.until(() => expect(part.live.firstElementChild).not.toBeNull());
    const live = part.live;
    const terminal = Required.of(part.fakes.opened[0]);

    part.fixture.destroy();
    const passed = InlineTerminalPart.pressOn(live, { ctrlKey: true });
    removeComposer();

    expect([terminal.element.parentElement, terminal.events.at(-1), passed, focused]).toEqual([null, "hidden", true, []]);
  });

  it("asks at its block while the terminal is busy, and New terminal runs in a terminal of its own at that block", async () => {
    part = await InlineTerminalPart.createAsync(["session-1", new TerminalRunNotTypedException("session-1", TerminalRunOutcome.Busy), "session-2"]);
    await part.runAsync(0);
    await part.runAsync(0);
    await Wait.until(() => expect(part.root.querySelector(".busy-new")).not.toBeNull());

    part.one(".busy-new").click();
    await Wait.until(() => expect(part.fakes.opened[1]?.element.parentElement).toBe(part.live));

    expect([part.root.querySelector(".busy"), part.starter.runs.at(-1)?.slice(4), part.fakes.opened.map(t => t.sessionId), part.fakes.opened[0]?.events.at(-1)])
      .toEqual([null, [null, null], ["session-1", "session-2"], "dispose"]);
  });

  it("shows what the terminal printed at its block once the terminal runs from another block, in place of the terminal", async () => {
    part = await InlineTerminalPart.createAsync(["session-1", "session-1"]);
    part.starter.outputs.set("run-1", FakeRunStarter.outputOf("total 0", "a.txt"));
    await part.runAsync(0);
    await Wait.until(() => expect(part.live.firstElementChild).not.toBeNull());

    await part.runAsync(1);
    await Wait.until(() => expect(part.root.querySelector(".output")).not.toBeNull());
    const output = part.one(".output").getBoundingClientRect();

    expect([PartReads.text(part.root, ".output .nol-code-block-body code"), part.live.childElementCount, getComputedStyle(part.live).display, output.height > 0])
      .toEqual(["total 0\na.txt", 0, "none", true]);
    AppearanceFixture.expectPixels(part.root.getBoundingClientRect().height, output.height);
  });

  it("fits the terminal inside the chat's history as the history resizes", async () => {
    part = await InlineTerminalPart.createInViewportAsync(["session-1"]);
    part.fakes.rowHeight = 16;
    await part.runAsync(0);
    await Wait.until(() => expect(part.fakes.opened[0]?.events).toContain("rows 12"));
    const terminal = Required.of(part.live.firstElementChild);
    const tall = terminal.getBoundingClientRect().height;

    part.viewport.style.height = "100px";
    await Wait.until(() => expect(part.fakes.opened[0]?.events.at(-1)).toBe("rows 5"));

    AppearanceFixture.expectPixels(tall, 192);
    AppearanceFixture.expectPixels(terminal.getBoundingClientRect().height, 80);
    expect(terminal.getBoundingClientRect().height).toBeLessThanOrEqual(part.viewport.getBoundingClientRect().height);
  });

  it("keeps the terminal at its own height outside the chat's history", async () => {
    part = await InlineTerminalPart.createAsync(["session-1"]);
    part.fakes.rowHeight = 16;
    await part.runAsync(0);
    await Wait.until(() => expect(part.live.firstElementChild).not.toBeNull());

    expect(part.fakes.opened[0]?.events.filter(t => t.startsWith("rows"))).toEqual([]);
    AppearanceFixture.expectPixels(part.root.getBoundingClientRect().height, 240);
  });

  it("takes no room and leaves Ctrl+` alone when the chat has no inline terminals", async () => {
    part = await InlineTerminalPart.createWithoutInlineAsync();
    const focused: string[] = [];
    const removeComposer = CommandTargetsService.of(part.context).provideComposer("c1", () => focused.push("c1"));

    const passed = InlineTerminalPart.pressOn(part.live, { ctrlKey: true });
    removeComposer();

    expect([passed, focused, part.root.querySelector(".busy, .output"), part.root.getBoundingClientRect().height]).toEqual([true, [], null, 0]);
  });
});
