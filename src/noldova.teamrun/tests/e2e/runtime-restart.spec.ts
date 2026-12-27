/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";

import "@noldova/context.core";
import { type Locator, expect } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const CUT_OFF: string = "Interrupted";

test("the window that stayed open shows what came while the runtime was gone, and opens a new chat", async ({ app }) => {
  const page = await app.openChatAsync();
  const messageOf = (text: string): Locator => page.locator("nol-teamrun-history-message").filter({ has: page.getByText(text, { exact: true }) });
  await app.sendAsync(`${CodexDouble.REPLY_PREFIX}Before the restart`);
  await expect(messageOf("Before the restart")).toHaveCount(1, { timeout: 60_000 });
  const listMessages = (chatId: string): string => app.run(["teamrun", "list-messages", chatId, "--json"]);
  const chatId = /"id":"([0-9a-f-]{36})"/.exec(app.run(["teamrun", "list-chats", "--json"]))?.[1] ?? "";
  await expect.poll(() => listMessages(chatId), TeamRunApp.pollOf(60_000)).not.toMatch(/"status":"(?:Pending|Running)"/);
  const held = path.join(app.dataFolder, "main-process-held");
  const sent = path.join(app.dataFolder, "message-sent");
  const environment = await app.electronApp.evaluate(() => ({ ...process.env }));

  const holding = app.electronApp.evaluate((_, files) => {
    const { existsSync: exists, writeFileSync: write } = process.getBuiltinModule("node:fs");
    write(files.held, "");
    for (const end = Date.now() + 60_000; !exists(files.sent) && Date.now() < end;);
  }, { held, sent });
  await expect.poll(() => existsSync(held), TeamRunApp.pollOf(10_000)).toBe(true);
  TeamRunApp.stopAlive(app.runtimeProcesses());
  const answer = app.run(["teamrun", "send", chatId, "--teammate", "Codex", `${CodexDouble.REPLY_PREFIX}Sent meanwhile`], environment);
  await expect.poll(() => app.run(["teamrun", "list-approvals", chatId, "--pending", "--json"], environment), TeamRunApp.pollOf(45_000)).toMatch(/"status":"Pending"/);
  writeFileSync(sent, "");
  await holding;

  expect(answer).toMatch(/^0 /);
  await expect(messageOf(`${CodexDouble.REPLY_PREFIX}Sent meanwhile`)).toHaveCount(1, { timeout: 60_000 });
  await page.locator("nol-teamrun-history-message").getByRole("button", { name: "Allow once", exact: true }).click();
  await expect(messageOf(CodexDouble.STANDARD_ANSWER)).toHaveCount(1, { timeout: 60_000 });
  await app.sendAsync(`${CodexDouble.REPLY_PREFIX}After the restart`);
  await expect(messageOf("After the restart")).toHaveCount(1, { timeout: 60_000 });
  await page.locator("nol-teamrun-projects-view").getByRole("button", { name: "New chat", exact: true }).click();
  await expect(TeamRunApp.tabOf(page, "New chat")).toHaveCount(1, { timeout: 60_000 });
});

for (const isWhole of [false, true]) {
  const what = isWhole ? "TeamRun" : "the runtime";

  test(`a teammate goes on in its session after ${what} was ended by force in the middle of a reply, its first one too`, async ({ app }) => {
    const answerOf = (text: string): Locator => app.page.locator("nol-teamrun-history-message").filter({ has: app.page.getByText(text, { exact: true }) });
    const endAsync = async (): Promise<void> => {
      if (!isWhole) {
        TeamRunApp.stopAlive(app.runtimeProcesses());
        return;
      }
      await app.endByForceAsync();
      await app.startAsync();
      await app.page.getByRole("tree", { name: "Chats" }).getByRole("treeitem").click({ timeout: 60_000 });
    };
    await app.openChatAsync();
    await app.sendAsync(`${CodexDouble.HOLD_PREFIX}First half`);
    await expect(answerOf("First half")).toHaveCount(1, { timeout: 60_000 });

    await endAsync();
    await expect(app.page.getByText(CUT_OFF, { exact: true })).toHaveCount(1, { timeout: 60_000 });
    await expect(answerOf("First half")).toHaveCount(1);
    await app.sendAsync(`${CodexDouble.HOLD_PREFIX}Second half`);
    await expect(answerOf("Second half")).toHaveCount(1, { timeout: 60_000 });

    await endAsync();
    await expect(app.page.getByText(CUT_OFF, { exact: true })).toHaveCount(2, { timeout: 60_000 });
    await expect(answerOf("Second half")).toHaveCount(1);
    await app.sendAsync(`${CodexDouble.REPLY_PREFIX}Goes on`);
    await expect(answerOf("Goes on")).toHaveCount(1, { timeout: 60_000 });

    const chatId = /"id":"([0-9a-f-]{36})"/.exec(app.run(["teamrun", "list-chats", "--json"]))?.[1] ?? "";
    const messages = app.run(["teamrun", "list-messages", chatId, "--json"]);
    const sessions = [...messages.matchAll(/"nativeSessionId":"([^"]+)","resumedNativeSession":(true|false)/gu)].map(t => t.slice(1).join(" resumed "));
    const id = sessions[0]?.split(" ")[0];
    expect(sessions).toEqual([`${id} resumed false`, `${id} resumed true`, `${id} resumed true`]);
  });
}
