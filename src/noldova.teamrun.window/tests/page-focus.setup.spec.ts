/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { page, userEvent } from "vitest/browser";

describe("The page's focus at a test's start", () => {
  it.each(["first", "second"])("lets the first Tab reach the test's button, though the test before removed a frame that had the focus, the %s time", async () => {
    const button = document.createElement("button");
    button.textContent = "Open";
    document.body.append(button);
    onTestFinished(() => button.remove());

    await userEvent.tab();

    expect(document.activeElement).toBe(button);
    const frame = document.createElement("iframe");
    onTestFinished(() => frame.remove());
    const loaded = new Promise(resolve => frame.addEventListener("load", resolve, { once: true }));
    frame.srcdoc = "<button>Inner</button>";
    document.body.append(frame);
    await loaded;
    await page.elementLocator(frame).click();

    expect(document.activeElement).toBe(frame);
  });
});
