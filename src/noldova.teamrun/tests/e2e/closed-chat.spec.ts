/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { ClosedChat } from "./fixtures/closed-chat.ts";
import { test } from "./fixtures/teamrun-app.fixture.ts";

test("closing a chat's tab lets go of its history while its composer still waits for a model list", async ({ app }) => {
  const chat = await ClosedChat.openAsync(app);
  await chat.waitForModelsAsync();

  await chat.closeAsync();
  await chat.openAnotherMenuAsync();

  await chat.expectHistoryCollectedAsync();
  expect(app.unexpectedFailures).toEqual([]);
});

test("a cancelled teammate dialog lets go of a closed chat while its model list loads", async ({ app }) => {
  const chat = await ClosedChat.openAsync(app);
  await chat.cancelWhileRefreshingAsync();

  await chat.closeAsync();
  await chat.openAnotherMenuAsync();

  await chat.expectHistoryCollectedAsync();
  expect(app.unexpectedFailures).toEqual([]);
});
