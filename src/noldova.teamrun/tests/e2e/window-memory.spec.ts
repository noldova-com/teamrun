/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { BusyChats } from "./fixtures/busy-chats.ts";
import { test } from "./fixtures/teamrun-app.fixture.ts";

test("a window with busy chats holds each step's text once, and gives it back when the chats close", async ({ app }) => {
  const chats = await BusyChats.openAsync(app);
  await chats.replyAsync(1);
  const settled = await chats.readHeapAsync();

  await chats.replyAsync(5);
  const grown = await chats.readHeapAsync();
  await chats.closeAsync();
  const closed = await chats.readHeapAsync();

  expect((grown - settled) / chats.stepsOf(5), "the bytes each finished step adds to the window's heap").toBeLessThan(BusyChats.HEAP_PER_STEP);
  expect(closed, "the window's heap once its chats are closed").toBeLessThan(settled);
  expect(app.unexpectedFailures).toEqual([]);
});
