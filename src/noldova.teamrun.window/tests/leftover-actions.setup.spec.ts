/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { userEvent } from "vitest/browser";

describe("The user actions of a test that ran out of time", () => {
  const typed = "typed by the test before";
  let field: HTMLInputElement;
  let steps: Promise<void> | null = null;

  beforeEach(() => {
    field = document.createElement("input");
    document.body.append(field);
    field.focus();
    onTestFinished(() => field.remove());
  });

  const typeAsync = async (into: HTMLInputElement): Promise<void> => {
    await userEvent.type(into, typed);
    await userEvent.keyboard("!");
  };

  it.fails("runs out of time while it types", { timeout: 1 }, async () => {
    steps = typeAsync(field);
    await steps;
  });

  it("don't reach the next test's page", async () => {
    await expect(steps).rejects.toThrow("came from a test that is over");

    await userEvent.keyboard("?");

    expect(field.value).toBe("?");
  });
});
