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
import { InlineTerminalPart } from "../../../fixtures/inline-terminal-part.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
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

  it("holds the chat's terminal at the block it ran from, at the terminal's height", async () => {
    part = await InlineTerminalPart.createAsync(["session-1"]);

    await part.runAsync(0);
    await Wait.until(() => expect(part.live.firstElementChild).not.toBeNull());
    const terminal = part.fakes.opened[0]?.element;
    terminal?.style.setProperty("height", "48px");

    expect([part.fakes.opened.map(t => t.sessionId), part.live.firstElementChild === terminal]).toEqual([["session-1"], true]);
    AppearanceFixture.expectPixels(part.root.getBoundingClientRect().height, 48);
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

  it("takes Ctrl+` inside the terminal to the chat's message box and leaves other keys alone", async () => {
    part = await InlineTerminalPart.createAsync(["session-1"]);
    const focused: string[] = [];
    const removeComposer = CommandTargetsService.of(part.context).provideComposer("c1", () => focused.push("c1"));
    await part.runAsync(0);
    await Wait.until(() => expect(part.live.firstElementChild).not.toBeNull());

    const passed = [part.press({ ctrlKey: true }), part.press({ ctrlKey: true, shiftKey: true }), part.press({})];
    removeComposer();

    expect([passed, focused]).toEqual([[false, true, true], ["c1"]]);
  });
});
