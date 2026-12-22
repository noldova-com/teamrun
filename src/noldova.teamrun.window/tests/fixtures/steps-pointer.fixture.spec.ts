/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { HistoryView } from "./history-view.fixture";
import { StepsPointer } from "./steps-pointer.fixture";

describe("StepsPointer", () => {
  const stops: (() => void)[] = [];
  let popup: HTMLElement;
  let pointer: StepsPointer;

  beforeEach(() => {
    popup = document.createElement("button");
    popup.className = "escape-popup";
    document.body.append(popup);
    popup.focus();
    pointer = new StepsPointer(new HistoryView(() => expect.unreachable(), () => expect.unreachable()));
  });

  afterEach(async () => {
    vi.useRealTimers();
    stops.splice(0).forEach(t => t());
    popup.remove();
    await pointer.confirmAsync();
  });

  function onEscape(act: (event: KeyboardEvent) => void): void {
    const heard = (event: KeyboardEvent): void => {
      if (event.key === "Escape")
        act(event);
    };
    window.addEventListener("keydown", heard, true);
    stops.push(() => window.removeEventListener("keydown", heard, true));
  }

  it("closes a popup that goes as Escape reaches the page", async () => {
    onEscape(() => popup.remove());

    await pointer.closeAsync(".escape-popup");

    expect(popup.isConnected).toBe(false);
  });

  it("fails for a popup that goes later than a second after Escape reached the page", async () => {
    const late = popup;
    onEscape(() => late.animate({ opacity: [1, 0] }, 1_500).addEventListener("finish", () => late.remove()));

    await expect(pointer.closeAsync(".escape-popup")).rejects.toThrow("to have a length of +0 but got 1");
  });

  it("fails for a popup that stays open", async () => {
    await expect(pointer.closeAsync(".escape-popup")).rejects.toThrow("to have a length of +0 but got 1");
  });

  it("fails with the key's name, not the popup's, when Escape never reaches the page", async () => {
    onEscape(event => event.stopImmediatePropagation());
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    const closing = expect(pointer.closeAsync(".escape-popup")).rejects.toThrow("Escape reaching the page did not happen within 10000 ms.");
    await vi.advanceTimersByTimeAsync(10_000);

    await closing;
  });
});
