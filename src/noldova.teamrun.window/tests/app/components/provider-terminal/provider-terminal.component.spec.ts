/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { Resources } from "../../../../src/resources";
import { CutTooltip } from "../../../fixtures/cut-tooltip.fixture";
import { HistoryView } from "../../../fixtures/history-view.fixture";
import { ProviderTerminalPart } from "../../../fixtures/provider-terminal-part.fixture";
import { RealTerminals } from "../../../fixtures/real-terminals.fixture";
import { RefusedSessionTerminals } from "../../../fixtures/refused-session-terminals.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ProviderTerminalComponent", () => {
  let part: ProviderTerminalPart;

  it("opens its session's terminal in its screen, under a heading row with the close button at its end", async () => {
    part = await ProviderTerminalPart.createAsync();
    const root = part.root.getBoundingClientRect();
    const head = part.box(".nol-teamrun-terminal-head");
    const close = part.box(".nol-teamrun-close-terminal");
    const screen = part.box(".nol-teamrun-terminal-screen");
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);

    expect([part.terminals.opens.map(t => [t.sessionId, t.maximumRows]), part.one(".nol-teamrun-terminal-title").textContent?.trim(),
      part.one(".nol-teamrun-close-terminal").getAttribute("aria-label"), screen.top >= head.bottom, part.root.querySelector(".nol-teamrun-terminal-unavailable")])
      .toEqual([[["session-1", Resources.providerTerminalRows]], Resources.formatTerminalHeading("Desk"), Resources.formatCloseTerminal("Desk"), true, null]);
    AppearanceFixture.expectPixels(root.width, 20 * rem);
    AppearanceFixture.expectPixels(close.right, root.right);
    AppearanceFixture.expectPixels(screen.height, 10 * rem);
  });

  it("says it can't show the terminal when the window refuses one, and hides the screen", async () => {
    part = await ProviderTerminalPart.createAsync(new Error("Terminal is off."));

    expect([part.one(".nol-teamrun-terminal-unavailable").textContent?.trim(), part.one(".nol-teamrun-terminal-screen").hidden, part.terminals.opens])
      .toEqual([Resources.terminalUnavailable, true, []]);
  });

  it("focuses its terminal, closes from its button, and disposes of the terminal once it goes", async () => {
    part = await ProviderTerminalPart.createAsync();

    part.fixture.componentInstance.focus();
    part.one(".nol-teamrun-close-terminal").click();
    part.fixture.destroy();
    await Wait.until(() => expect(part.terminals.disposed).toEqual(["session-1"]));

    expect([part.terminals.focused, part.closed]).toEqual([["session-1"], 1]);
  });

  it.each([
    { look: "fits", opened: "11rem", grown: "12rem" },
    { look: "outgrows its scroll area", opened: "11rem", grown: "20rem" },
    { look: "is too tall from its opening", opened: "20rem", grown: "22rem" }
  ])("keeps its last row in view on focus and while it grows with the focus in it when it $look, and leaves the scroll alone without the focus",
    async ({ opened, grown }) => {
    part = await ProviderTerminalPart.createAsync();
    const scroller = document.createElement("div");
    Object.assign(scroller.style, { height: "16rem", overflow: "auto" });
    part.root.before(scroller);
    scroller.append(part.root);
    part.root.style.marginBlockStart = "10rem";
    const terminal = part.one(".nol-teamrun-fake-terminal");
    const below = (): number => Math.abs(part.root.getBoundingClientRect().bottom - scroller.getBoundingClientRect().bottom);

    terminal.style.blockSize = opened;
    await HistoryView.renderedFrameAsync();
    await HistoryView.renderedFrameAsync();
    const unfocused = scroller.scrollTop;
    part.fixture.componentInstance.focus();
    const onFocus = below();
    terminal.tabIndex = -1;
    terminal.focus({ preventScroll: true });
    terminal.style.blockSize = grown;
    await Wait.until(() => expect(below()).toBeLessThanOrEqual(1));
    await HistoryView.renderedFrameAsync();
    await HistoryView.renderedFrameAsync();
    const onGrowth = below();
    scroller.replaceWith(part.root);

    expect([unfocused, onFocus <= 1, onGrowth <= 1]).toEqual([0, true, true]);
  });

  it("disposes of its first session's terminal and opens the new one in its screen when its session changes", async () => {
    part = await ProviderTerminalPart.createAsync();

    part.fixture.componentRef.setInput("sessionId", "session-2");
    await Wait.until(() => expect(part.terminals.disposed).toEqual(["session-1"]));
    await part.fixture.whenStable();
    const screen = part.box(".nol-teamrun-terminal-screen");
    const shown = part.box(".nol-teamrun-terminal-screen .nol-teamrun-fake-terminal");
    part.fixture.componentInstance.focus();

    expect([part.terminals.opens.map(t => t.sessionId), [...part.root.querySelectorAll(".nol-teamrun-fake-terminal")].map(t => t.textContent),
      part.terminals.focused, shown.top >= screen.top - 0.5 && shown.bottom <= screen.bottom + 0.5 && shown.height > 0])
      .toEqual([["session-1", "session-2"], ["session-2"], ["session-2"], true]);
  });

  it("says it can't show the terminal when its new session is refused, hides the screen and focuses nothing", async () => {
    part = await ProviderTerminalPart.createWithAsync(new RefusedSessionTerminals("session-2"));

    part.fixture.componentRef.setInput("sessionId", "session-2");
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-terminal-unavailable")).not.toBeNull());
    part.fixture.componentInstance.focus();

    expect([part.one(".nol-teamrun-terminal-unavailable").textContent?.trim(), part.box(".nol-teamrun-terminal-screen").height, part.terminals.disposed,
      part.terminals.focused, part.root.querySelectorAll(".nol-teamrun-fake-terminal").length])
      .toEqual([Resources.terminalUnavailable, 0, ["session-1"], [], 0]);
  });

  it("shows the screen again, without the note, once a refused session gives way to one that opens", async () => {
    part = await ProviderTerminalPart.createWithAsync(new RefusedSessionTerminals("session-1"));
    const refused = part.root.querySelector(".nol-teamrun-terminal-unavailable") !== null;

    part.fixture.componentRef.setInput("sessionId", "session-2");
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-terminal-unavailable")).toBeNull());
    await part.fixture.whenStable();
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    part.fixture.componentInstance.focus();

    expect([refused, part.terminals.opens.map(t => t.sessionId), part.terminals.focused]).toEqual([true, ["session-2"], ["session-2"]]);
    AppearanceFixture.expectPixels(part.box(".nol-teamrun-terminal-screen").height, 10 * rem);
  });

  it("shows its cut heading whole in a tooltip", async () => {
    part = await ProviderTerminalPart.createAsync();

    expect(CutTooltip.of(part.one(".nol-teamrun-terminal-title"))).toBe(Resources.formatTerminalHeading("Desk"));
  });

  it.each([ThemeMode.Light, ThemeMode.Dark])("keeps its terminal's text readable on its own dark ground in a see-through window: %s", async mode => {
    const words = ["plain", "red", "green", "yellow", "blue", "gray"];
    const output = ["", 31, 32, 33, 34, 90].map((color, index) => `\u001b[${color}m${words[index]}\u001b[0m`).join(" ");
    AppearanceFixture.apply(DefaultTheme.theme, mode);
    document.body.style.setProperty("--nol-view-surface", "color-mix(in srgb, var(--nol-panel) 60%, transparent)");
    try {
      part = await ProviderTerminalPart.createWithAsync(await RealTerminals.startAsync(output));
      const shown = (): [string, string][] => [...part.root.querySelectorAll(".xterm-rows span")]
        .map((t): [string, string] => [t.textContent?.trim() ?? "", getComputedStyle(t).color]).filter(([text]) => text !== "");
      await Wait.until(() => expect(shown().map(([text]) => text)).toEqual(words), { timeout: 10_000 });
      const ground = getComputedStyle(part.one(".nol-teamrun-terminal-screen")).backgroundColor;

      expect(shown().filter(([, color]) => AppearanceFixture.contrast(color, ground) < 4.5)).toEqual([]);
      part.fixture.destroy();
    }
    finally {
      await RealTerminals.stopAsync();
      document.body.style.removeProperty("--nol-view-surface");
      AppearanceFixture.reset();
    }
  });
});
