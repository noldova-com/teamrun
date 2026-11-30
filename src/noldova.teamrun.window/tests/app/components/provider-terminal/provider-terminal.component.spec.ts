/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { Resources } from "../../../../src/resources";
import { ProviderTerminalPart } from "../../../fixtures/provider-terminal-part.fixture";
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
      part.one(".nol-teamrun-close-terminal").getAttribute("aria-label"), screen.top >= head.bottom])
      .toEqual([[["session-1", Resources.providerTerminalRows]], Resources.formatTerminalHeading("Desk"), Resources.formatCloseTerminal("Desk"), true]);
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
});
