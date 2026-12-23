/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { userEvent } from "vitest/browser";

describe("The page's focus at a test's start", () => {
  it.each(["first", "second"])("lets the first Tab reach the test's button, though the test before left the page by Tab, the %s time", async () => {
    const button = document.createElement("button");
    button.textContent = "Open";
    document.body.append(button);
    try {
      await userEvent.tab();

      expect(document.activeElement).toBe(button);

      await userEvent.tab();

      expect(document.activeElement).toBe(document.body);
    } finally {
      button.remove();
    }
  });
});
