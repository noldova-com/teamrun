/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ScrollReveal } from "../../../src/app/models/scroll-reveal";
import { Wait } from "../../fixtures/wait.fixture";

describe("ScrollReveal", () => {
  let element: HTMLElement;

  beforeEach(() => {
    element = document.createElement("div");
    document.body.append(element);
  });

  afterEach(() => element.remove());

  it("reveals once its element is first sized, then stops watching", async () => {
    let reveals = 0;

    ScrollReveal.whenSized(element, () => reveals++);
    await Wait.until(() => expect(reveals).toBe(1));
    let resizes = 0;
    const watcher = new ResizeObserver(() => resizes++);
    watcher.observe(element);
    await Wait.until(() => expect(resizes).toBe(1));
    element.style.height = "40px";
    await Wait.until(() => expect(resizes).toBe(2));
    watcher.disconnect();

    expect(reveals).toBe(1);
  });
});
