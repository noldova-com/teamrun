/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { expect } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

interface IFrameLog {
  clicked: number;
  readonly frames: string[];
}

declare global {
  var nolFrameLog: IFrameLog | undefined;
}

const OPENED: string = "Travel notes";
const LEFT: string = "Shopping list";
const SWITCHES: number = 6;
const HELD: number = 800;

test("a chat opened from the list shows its messages in the first frame of its tab, with the chat before in view until then, over 6 switches",
  async ({ app }, testInfo) => {
  const page = await app.openChatAsync();
  const projectId = /"id":"([0-9a-f-]{36})"/.exec(app.run(["teamrun", "open-folder", app.work, "--json"]))?.[1];
  for (const title of [OPENED, LEFT]) {
    app.run(["teamrun", "new-chat", String(projectId), "--title", title, "--json"]);
    await page.getByRole("treeitem", { name: title }).first().click({ timeout: 60_000 });
    const panel = page.getByRole("tabpanel", { name: title, exact: true });
    await expect(panel.getByRole("combobox", { name: "Message", exact: true })).toBeEditable({ timeout: 60_000 });
    await app.sendAsync(`${CodexDouble.REPLY_PREFIX}Answer in ${title}.`);
    await expect(panel.getByText(`Answer in ${title}.`, { exact: true }).last()).toBeVisible({ timeout: 60_000 });
    await expect(panel.getByRole("button", { name: "Send", exact: true })).toBeVisible({ timeout: 60_000 });
  }
  await page.evaluate(() => {
    const log: IFrameLog = { clicked: Number.POSITIVE_INFINITY, frames: [] };
    document.addEventListener("click", t => { log.clicked = t.timeStamp; }, { capture: true });
    const isShown = (element: HTMLElement): boolean => element.checkVisibility({ visibilityProperty: true }) && element.clientHeight > 0;
    const read = (): string => {
      const chat = [...document.querySelectorAll<HTMLElement>("nol-teamrun-conversation")].find(isShown);
      if (Object.isUndefined(chat))
        return "no chat";
      const rows = [...chat.querySelectorAll<HTMLElement>("nol-teamrun-history [data-nol-row]")].filter(isShown);
      return rows.length === 0 ? "an empty chat" : "messages";
    };
    const watch = (): void => {
      const painted = new MessageChannel();
      painted.port1.onmessage = () => {
        painted.port1.close();
        const elapsed = performance.now() - log.clicked;
        if (elapsed >= 0)
          log.frames.push(`${String(Math.round(elapsed))} ${read()}`);
      };
      painted.port2.postMessage(null);
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
    globalThis.nolFrameLog = log;
  });

  const switches: (readonly string[])[] = [];
  for (let index = 0; index < SWITCHES; index++) {
    await TeamRunApp.showTabAsync(page, OPENED);
    await page.getByRole("button", { name: `Close ${OPENED}`, exact: true }).click();
    await expect(TeamRunApp.tabOf(page, OPENED)).toHaveCount(0);
    await expect(page.getByRole("tabpanel", { name: LEFT, exact: true }).getByText(`Answer in ${LEFT}.`, { exact: true }).last())
      .toBeVisible({ timeout: 60_000 });
    await page.evaluate(() => {
      const log = globalThis.nolFrameLog;
      if (Object.isUndefined(log))
        throw new Error("The frames aren't watched.");
      log.clicked = Number.POSITIVE_INFINITY;
      log.frames.length = 0;
    });
    await page.getByRole("treeitem", { name: OPENED }).first().click();
    await expect(page.getByRole("tabpanel", { name: OPENED, exact: true }).getByText(`Answer in ${OPENED}.`, { exact: true }).last())
      .toBeVisible({ timeout: 60_000 });
    switches.push(await page.evaluate(() => [...globalThis.nolFrameLog?.frames ?? []]));
  }
  await testInfo.attach("frames", { body: switches.map(t => t.join("\n")).join("\n\n"), contentType: "text/plain" });

  expect(switches.every(t => t.length > 0)).toBe(true);
  expect(switches.map(t => t.filter(u => !u.endsWith(" messages") && Number.parseInt(u, 10) < HELD))).toEqual(switches.map(() => []));
  expect(app.unexpectedFailures).toEqual([]);
});
