/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

type ComposerErrors = string[];

declare global {
  var composerErrors: ComposerErrors | undefined;
  var composerFieldHeight: number | undefined;
}

const LINES: number = 12;
const SENDS: number = 3;
const QUESTION: string = "Release 1.2 today?";
const ANSWER: string = "Yes, release it today.";
const TEAMMATE: string = "Sol";
const DRAFT: string = "Fix the link in the notes first.";

test.describe("the composer", () => {
  test("sends tall messages one after another, its field shrinking each time, with no ResizeObserver loop error in the window", async ({ app }) => {
    const page = await app.openChatAsync();
    await page.evaluate(() => {
      const errors: ComposerErrors = [];
      globalThis.composerErrors = errors;
      window.addEventListener("error", event => errors.push(event.message));
    });
    const field = page.getByRole("combobox", { name: "Message", exact: true });
    const emptyHeight = await field.evaluate(element => {
      new ResizeObserver(() => {
        globalThis.composerFieldHeight = element.getBoundingClientRect().height;
      }).observe(element);
      return element.getBoundingClientRect().height;
    });

    for (let send = 1; send <= SENDS; send++) {
      const last = `Line ${LINES} of message ${send}.`;
      await app
        .sendAsync([`${CodexDouble.REPLY_PREFIX}Answer ${send}`, ...Array.from({ length: LINES }, (_, t) => `Line ${t + 1} of message ${send}.`)].join("\n"));
      await expect(page.getByText(last)).toHaveCount(2, { timeout: 60_000 });
      await expect(field).toHaveValue("");
    }
    await expect.poll(() => page.evaluate(() => globalThis.composerFieldHeight), TeamRunApp.pollOf()).toBe(emptyHeight);

    expect(await page.evaluate(() => globalThis.composerErrors)).toEqual([]);
    expect(app.unexpectedFailures).toEqual([]);
  });

  test("puts the answer a teammate suggests for its flag under the draft, selected, takes it out on Undo, and sends it on Enter", async ({ app }) => {
    const page = await app.openChatAsync();
    const field = page.getByRole("combobox", { name: "Message", exact: true });
    const selectedAsync = (): Promise<string> => field.evaluate(t => t instanceof HTMLTextAreaElement ? t.value.slice(t.selectionStart, t.selectionEnd) : "");
    await app.sendAsync(`${CodexDouble.SUGGESTION_PREFIX}${QUESTION}${CodexDouble.SUGGESTION_SEPARATOR}${ANSWER}`);
    const answer = page.locator("nol-teamrun-person-flags").getByRole("button", { name: "Answer", exact: true });
    await expect(page.getByText(`${CodexDouble.SUGGESTION_PREFIX}raised`, { exact: true })).toBeVisible({ timeout: 60_000 });

    await answer.click();
    await expect(field).toHaveValue(`> ${QUESTION}\n\n${ANSWER}`);
    expect(await selectedAsync()).toBe(ANSWER);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(field).toHaveValue("");

    await field.fill(DRAFT);
    await answer.click();
    await expect(field).toHaveValue(`${DRAFT}\n\n> ${QUESTION}\n\n${ANSWER}`);
    expect(await selectedAsync()).toBe(ANSWER);
    await page.keyboard.press("Enter");

    await expect(field).toHaveValue("");
    await expect(answer).toBeHidden({ timeout: 60_000 });
    expect(app.unexpectedFailures).toEqual([]);
  });

  test("gives an answer that names a teammate to the default teammate who raised the flag too, also while the named one answers the chat", async ({ app }) => {
    const page = await app.openChatAsync();
    await app.sendAsync(`${CodexDouble.REPLY_PREFIX}Ready`);
    await expect(page.getByText("Ready", { exact: true })).toBeVisible({ timeout: 60_000 });
    const chatId = /"id":"([0-9a-f-]{36})"/.exec(app.run(["teamrun", "list-chats", "--json"]))?.[1] ?? "";
    const providerId = /"id":"([^"]+)"/.exec(app.run(["teamrun", "list-providers", "--json"]))?.[1] ?? "";
    const field = page.getByRole("combobox", { name: "Message", exact: true });
    await app.sendAsync(`${CodexDouble.SUGGESTION_PREFIX}${QUESTION}${CodexDouble.SUGGESTION_SEPARATOR}@${TEAMMATE} can do it.`);
    const answer = page.locator("nol-teamrun-person-flags").getByRole("button", { name: "Answer", exact: true });
    await expect(page.getByText(`${CodexDouble.SUGGESTION_PREFIX}raised`, { exact: true })).toBeVisible({ timeout: 60_000 });
    await app.sendAsync(`${CodexDouble.TEAMMATE_PREFIX}${TEAMMATE} ${providerId} ${chatId}`);
    await page.locator("nol-permission-card").getByRole("button", { name: "Allow once", exact: true }).click({ timeout: 60_000 });
    await expect(page.getByText(`${CodexDouble.TEAMMATE_PREFIX}${TEAMMATE} added`, { exact: true })).toBeVisible({ timeout: 60_000 });
    const replies = (): readonly number[] => {
      const messages = app.run(["teamrun", "list-messages", chatId, "--json"]);
      return [/"author":"Provider"/g, new RegExp(`"teammateName":"${TEAMMATE}"`, "g"), /"status":"(Pending|Running)"/g].map(t => [...messages.matchAll(t)].length);
    };
    await app.sendAsync(`@${TEAMMATE} say hello.`);
    await expect.poll(replies, TeamRunApp.pollOf(60_000)).toEqual([4, 1, 0]);

    await answer.click();
    await expect(field).toHaveValue(`> ${QUESTION}\n\n@${TEAMMATE} can do it.`);
    await page.keyboard.press("Enter");

    await expect(field).toHaveValue("");
    await expect(answer).toBeHidden({ timeout: 60_000 });
    await expect.poll(replies, TeamRunApp.pollOf(60_000)).toEqual([6, 2, 0]);
    expect(app.unexpectedFailures).toEqual([]);
  });
});
