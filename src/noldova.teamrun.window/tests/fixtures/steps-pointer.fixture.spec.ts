/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type {} from "@vitest/browser-playwright";
import { cdp } from "vitest/browser";

import { DeferredResponse } from "./deferred-response.fixture";
import { HistoryView } from "./history-view.fixture";
import { StepsPointer } from "./steps-pointer.fixture";

describe("StepsPointer", () => {
  const escape = { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 } as const;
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

  it.each([
    ["one a script dispatches", (): unknown => document.dispatchEvent(new KeyboardEvent("keydown", { ...escape, bubbles: true })), [false, false, false]],
    ["a repeated one", (): unknown => cdp().send("Input.dispatchKeyEvent", { ...escape, autoRepeat: true }), [true, true, false]],
    ["one with Shift", (): unknown => cdp().send("Input.dispatchKeyEvent", { ...escape, modifiers: 8 }), [true, false, true]]
  ])("fails with the key's name when its own Escape never reaches the page, though %s does and the popup goes", async (_, sendAsync, other) => {
    const stopped = new DeferredResponse();
    const heard: KeyboardEvent[] = [];
    onEscape(event => {
      heard.push(event);
      if (heard.length > 1)
        return;
      event.stopImmediatePropagation();
      stopped.resolve(null);
    });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    const closing = expect(pointer.closeAsync(".escape-popup")).rejects.toThrow("Escape reaching the page did not happen within 10000 ms.");
    await stopped.promise;
    await sendAsync();
    popup.remove();
    await vi.advanceTimersByTimeAsync(10_000);

    await closing;
    expect(heard.map(t => [t.isTrusted, t.repeat, t.shiftKey])).toEqual([[true, false, false], other]);
  });
});
