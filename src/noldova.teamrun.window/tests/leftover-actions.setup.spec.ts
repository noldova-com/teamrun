/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { userEvent } from "vitest/browser";

import { DeferredResponse } from "./fixtures/deferred-response.fixture";

describe("The user actions of a test that ran out of time", () => {
  let isOver = false;
  let field: HTMLInputElement;
  let steps: Promise<void> | null = null;
  let pressed: Promise<void> | null = null;

  beforeEach(() => {
    field = document.createElement("input");
    document.body.append(field);
    field.focus();
    onTestFinished(() => field.remove());
  });

  const typeAsync = async (into: HTMLInputElement): Promise<void> => {
    await userEvent.type(into, "typed by the test before");
    while (!isOver)
      await userEvent.keyboard("!");
  };

  it.fails("runs out of time while it types", { timeout: 1 }, async () => {
    steps = typeAsync(field);
    await steps;
  });

  it("don't reach the next test's page", async () => {
    onTestFinished(() => {
      isOver = true;
    });

    await expect(steps).rejects.toThrow("came from a test that ran out of time");

    await userEvent.keyboard("?");

    expect(field.value).toBe("?");
  });

  it.fails("runs out of time while it waits between two of its actions", { timeout: 1 }, async () => {
    const waiting = new DeferredResponse();
    pressed = waiting.promise.then(() => userEvent.keyboard("!"));
    onTestFinished(async () => {
      waiting.resolve(null);
      await Promise.allSettled([pressed]);
    });

    await pressed;
  });

  it("are refused also when none was running at that test's end", async () => {
    await expect(pressed).rejects.toThrow("came from a test that ran out of time");
  });

  describe("beside a suite's own hook", () => {
    let isHovered = false;

    beforeAll(async () => {
      await userEvent.hover(document.body);
      isHovered = true;
    });

    it("leave that hook's actions alone after a test that ended in time", () => {
      expect(isHovered).toBe(true);
    });
  });
});
