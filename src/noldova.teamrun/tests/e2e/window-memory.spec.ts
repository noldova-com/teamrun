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

test("a window with busy chats holds the texts of one reply a chat twice at most, and gives all back when the chats close", async ({ app }) => {
  const chats = await BusyChats.openAsync(app);
  await chats.replyAsync();
  const open = await chats.readTextsAsync();
  await chats.closeAsync();
  const closed = await chats.readTextsAsync();

  expect(open.names, "the finished steps whose text the window holds").toEqual(chats.steps);
  expect(chats.steps.filter(t => open.copiesOf(t).length > 1).length, "the steps held more than once").toBeLessThanOrEqual(chats.oneReplyEach);
  expect(closed.names, "the steps still held once their chats are closed").toEqual([]);
  expect(app.unexpectedFailures).toEqual([]);
});
