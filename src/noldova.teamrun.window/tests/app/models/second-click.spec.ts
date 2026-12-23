/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SecondClick } from "../../../src/app/models/second-click";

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
});
