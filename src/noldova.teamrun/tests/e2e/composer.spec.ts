/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { DocsScene } from "./fixtures/docs-scene.ts";
import { DocsTeam } from "./fixtures/docs-team.ts";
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
const DRAFT: string = "Fix the link in the notes first.";
const MISSPELLED: string = "wrold";
const SPELLED: string = "world";
const CELLS: string = "Ana\t8";
const PIXEL: string = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

test.describe("the composer", () => {
  test("offers the right word for a misspelled one from TeamRun's own dictionary on Linux", async ({ app }) => {
    test.skip(process.platform !== "linux", "Only Linux checks spelling with the dictionary TeamRun ships.");
    const page = await app.openChatAsync();
    const field = page.getByRole("combobox", { name: "Message", exact: true });
    const suggestion = page.locator("[data-place=\"desktop.field\"] [data-command=\"desktop.replaceMisspelling\"]").first();

    await expect(async () => {
      await page.keyboard.press("Escape");
      await field.fill("");
      await field.pressSequentially(`${MISSPELLED} `);
      await field.click({ button: "right", position: { x: 20, y: 12 } });
      await expect(suggestion).toHaveText(SPELLED, { timeout: 2_000 });
    }).toPass({ timeout: 60_000 });
    await suggestion.click();

    await expect(field).toHaveValue(`${SPELLED} `);
    expect(app.unexpectedFailures).toEqual([]);
  });

  test("types the text of copied cells, which come with a picture of them, and attaches a picture copied alone", async ({ app }) => {
    const page = await app.openChatAsync();
    const field = page.getByRole("combobox", { name: "Message", exact: true });
    const pictures = page.locator(".nol-teamrun-composer-preview");

    await app.electronApp.evaluate(({ clipboard, ClipboardItem }, [text, picture]) => clipboard.write([new ClipboardItem({
      "text/plain": text, "text/html": `<table><tr><td>${text}</td></tr></table>`, "image/png": new Blob([Buffer.from(picture, "base64")], { type: "image/png" })
    })]), [CELLS, PIXEL] as const);
    await field.press("ControlOrMeta+v");
    await expect(field).toHaveValue(CELLS);
    await expect(pictures).toHaveCount(0);

    await app.electronApp.evaluate(({ clipboard, ClipboardItem }, picture) =>
      clipboard.write([new ClipboardItem({ "image/png": new Blob([Buffer.from(picture, "base64")], { type: "image/png" }) })]), PIXEL);
    await field.press("ControlOrMeta+v");
    await expect(pictures).toHaveCount(1, { timeout: 30_000 });

    await expect(field).toHaveValue(CELLS);
    expect(app.unexpectedFailures).toEqual([]);
  });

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

  test("gives an answer that names a teammate to the one who raised the flag too, also while the named one answers the chat", async ({ app }) => {
    const scene = new DocsScene();
    const page = await app.openChatAsync(scene.variablesIn(app.work));
    const team = await DocsTeam.seedAsync(app, page, scene);
    const field = team.panel.getByRole("combobox", { name: "Message", exact: true });
    const picker = team.panel.locator(".nol-teamrun-composer-picker").filter({ visible: true });
    await app.sendAsync(`@${DocsTeam.BUILDER} say hello.`);
    await expect(picker).toContainText(`@${DocsTeam.BUILDER}`);
    await app.sendAsync(`${CodexDouble.SUGGESTION_PREFIX}${QUESTION}${CodexDouble.SUGGESTION_SEPARATOR}${CodexDouble.ESCAPED_MENTION}${DocsTeam.REVIEWER} can do it.`);
    const answer = page.locator("nol-teamrun-person-flags").getByRole("button", { name: "Answer", exact: true });
    await expect(page.getByText(`${CodexDouble.SUGGESTION_PREFIX}raised`, { exact: true })).toBeVisible({ timeout: 60_000 });
    const replies = (): readonly number[] => {
      const messages = app.run(["teamrun", "list-messages", team.chatId, "--json"]);
      return [`"teammateName":"${DocsTeam.BUILDER}"`, `"teammateName":"${DocsTeam.REVIEWER}"`, "\"status\":\"(Pending|Running)\""]
        .map(t => [...messages.matchAll(new RegExp(t, "g"))].length);
    };
    await app.sendAsync(`@${DocsTeam.REVIEWER} say hello.`);
    await expect.poll(replies, TeamRunApp.pollOf(60_000)).toEqual([2, 1, 0]);
    await expect(picker).toContainText(`@${DocsTeam.REVIEWER}`);

    await page.evaluate(() => {
      const record = (event: KeyboardEvent, phase: string): void => {
        if (event.key !== "Enter")
          return;
        const target = event.target instanceof Element ? event.target : null;
        const composer = target?.closest("nol-teamrun-composer") ?? null;
        const send = composer?.querySelector(".nol-teamrun-composer-send") ?? null;
        const deliver = composer?.querySelector(".nol-teamrun-composer-deliver .nol-split-text-button-main") ?? null;
        document.body.dataset["enter"] = `${document.body.dataset["enter"] ?? ""}${JSON.stringify({
          phase,
          target: target === null ? null : `${target.tagName.toLowerCase()}.${[...target.classList].join(".")}`,
          isComposing: event.isComposing,
          isHandled: event.defaultPrevented,
          isListOpen: target?.getAttribute("aria-expanded") ?? null,
          isSendDisabled: send instanceof HTMLButtonElement ? send.disabled : null,
          isDeliverDisabled: deliver instanceof HTMLButtonElement ? deliver.getAttribute("aria-disabled") === "true" : null
        })}\n`;
      };
      window.addEventListener("keydown", event => record(event, "before"), { capture: true });
      window.addEventListener("keydown", event => record(event, "after"));
    });
    await answer.click();
    await expect(field).toHaveValue(`> ${QUESTION}\n\n@${DocsTeam.BUILDER}\n\n@${DocsTeam.REVIEWER} can do it.`);
    await page.keyboard.press("Enter");

    const seen = await page.evaluate(() => document.body.dataset["enter"] ?? "no Enter reached the window");
    await expect(field, `the box after Enter, which the window saw as:\n${seen}`).toHaveValue("");
    await expect(answer).toBeHidden({ timeout: 60_000 });
    await expect.poll(replies, TeamRunApp.pollOf(60_000)).toEqual([3, 2, 0]);
    expect(app.unexpectedFailures).toEqual([]);
  });
});
