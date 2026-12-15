/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { userEvent } from "vitest/browser";

import { Wait } from "./fixtures/wait.fixture";

describe("The pointer at a test's start", () => {
  it.each(["first", "second"])("is over nothing, though the test before left it over the page, the %s time", async () => {
    await Wait.until(() => expect(document.querySelector(":hover")).toBeNull());
    await userEvent.hover(document.body);

    await Wait.until(() => expect(document.querySelector(":hover")).not.toBeNull());
  });
});
