/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SecondClick } from "../../../src/app/models/second-click";
import { SlippedClickCase } from "../../fixtures/slipped-click-case.fixture";
import { SlowDoubleClick } from "../../fixtures/slow-double-click.fixture";

describe("SecondClick", () => {
  let button: HTMLButtonElement;
  let pressed: number;
  let seen: number;

  const click = (detail: number): boolean => button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail }));

  beforeEach(() => {
    pressed = 0;
    seen = 0;
    button = document.createElement("button");
    button.addEventListener("click", () => pressed++);
    document.body.append(button);
  });

  afterEach(() => button.remove());

  it("takes the second click of a double-click wherever it lands, once, and keeps it from what it lands on", () => {
    SecondClick.watch(document, () => seen++);

    const passed = [click(2), click(2)];

    expect([seen, pressed, passed]).toEqual([1, 1, [false, true]]);
  });

  it("leaves a click that starts anew alone and stops watching with it", () => {
    SecondClick.watch(document, () => seen++);

    const passed = [click(1), click(2)];

    expect([seen, pressed, passed]).toEqual([0, 2, [true, true]]);
  });

  it("takes the second click once when what was pressed goes before the release, and leaves the next click alone", async () => {
    button.addEventListener("click", () => SecondClick.watch(document, () => seen++), { once: true });

    await SlowDoubleClick.onAsync(button, () => button.remove());
    document.body.append(button);
    const taken = [seen, pressed];
    const passed = [click(1), click(2)];

    expect([taken, seen, pressed, passed]).toEqual([[1, 1], 1, 3, [true, true]]);
  });

  it("takes the second click once when what was pressed stays, and keeps it from it", async () => {
    button.addEventListener("click", () => SecondClick.watch(document, () => seen++), { once: true });

    await SlowDoubleClick.onAsync(button, () => undefined);

    expect([seen, pressed]).toEqual([1, 1]);
  });

  it.each([
    new SlippedClickCase("takes the second click of a hand that slips a little", 4, 1),
    new SlippedClickCase("takes no second click from a drag", 40, 0)
  ])("$shown, also when what was pressed goes before the release", async ({ slip, taken }) => {
    button.addEventListener("click", () => SecondClick.watch(document, () => seen++), { once: true });

    await SlowDoubleClick.onAsync(button, () => button.remove(), slip);

    expect(seen).toBe(taken);
  });

  it("takes no second click from a drag that ends on what was pressed", async () => {
    button.style.height = "100px";
    button.addEventListener("click", () => SecondClick.watch(document, () => seen++), { once: true });

    await SlowDoubleClick.onAsync(button, () => undefined, 40);

    expect(seen).toBe(0);
  });

  it("stops watching with a press that starts anew", () => {
    SecondClick.watch(document, () => seen++);

    for (const detail of [1, 2])
      for (const type of ["mousedown", "mouseup"])
        button.dispatchEvent(new MouseEvent(type, { bubbles: true, detail }));

    expect(seen).toBe(0);
  });

  it("takes no second click from another button's release", () => {
    SecondClick.watch(document, () => seen++);
    button.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, detail: 2 }));

    button.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, detail: 2, button: 2 }));
    const early = seen;
    button.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, detail: 2 }));

    expect([early, seen]).toEqual([0, 1]);
  });
});
