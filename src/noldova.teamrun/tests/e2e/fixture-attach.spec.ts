/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { expect } from "playwright/test";

import { LinkedSite } from "./fixtures/linked-site.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

type WindowLeave = "no window" | "pending" | "refused" | "allowed";

declare global {
  var windowLeave: WindowLeave | undefined;
}

async function refuseLeaveAsync(app: TeamRunApp): Promise<string> {
  const page = await app.startAsync();
  await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeVisible({ timeout: 30_000 });
  const address = page.url();
  await app.electronApp.evaluate(({ webContents }, shown) => {
    const contents = webContents.getAllWebContents().find(t => t.getURL() === shown);
    globalThis.windowLeave = contents === undefined ? "no window" : "pending";
    contents?.on("will-navigate", event => {
      globalThis.windowLeave = event.defaultPrevented ? "refused" : "allowed";
    });
    void contents?.executeJavaScript("location.href = 'https://example.com/'; true");
  }, address);
  await expect.poll(() => app.electronApp.evaluate(() => String(globalThis.windowLeave)), TeamRunApp.pollOf(30_000)).toBe("refused");
  return address;
}

test("reads a window's tree at teardown at once after the window refused a navigation, which Playwright otherwise waits on until the snapshot's limit",
  async ({ app }, testInfo) => {
    const address = await refuseLeaveAsync(app);

    await app.attachAsync(testInfo, false);
    const tree = String(testInfo.attachments.find(t => t.name === "window-0.txt")?.body ?? "");

    expect([tree.split("\n")[0], tree.includes("button \"Settings\""), tree.includes("TimeoutError")]).toEqual([address, true, false]);
  });

test("reads the main window's tree for a test's own snapshot at once after the window refused a navigation", async ({ app }, testInfo) => {
  await refuseLeaveAsync(app);

  await app.snapshotAsync(testInfo, "after-leave");
  const tree = String(testInfo.attachments.find(t => t.name === "after-leave.txt")?.body ?? "");

  expect([tree.includes("button \"Settings\""), tree.includes("TimeoutError")]).toEqual([true, false]);
});

test("reads each log once and skips one that went between the folder's listing and its read, as a start's log the runtime renamed, or a folder", () => {
  const folder = test.info().outputPath("logs");
  mkdirSync(path.join(folder, "nested"), { recursive: true });
  writeFileSync(path.join(folder, "main.log"), "kept");
  const listed = readdirSync(folder).sort().map(t => path.join(folder, t));
  const gone = path.join(folder, "start-1.log");

  const read = TeamRunApp.readLogs([...listed, gone]).map(([file, body]) => [path.basename(file), body.toString("utf8")]);

  expect(read).toEqual([["main.log", "kept"]]);
});

test("lists each web view's guest with its contents and every web contents with its type and address at teardown", async ({ app }, testInfo) => {
  const page = await app.openChatAsync();
  const site = await LinkedSite.startAsync();
  try {
    await app.nameLocalSitesAsync(site.origin);
    await site.openFirstAsync(page);
    await site.expectShownAsync(app.electronApp, page, "One");

    await app.attachAsync(testInfo, false);
    const lines = String(testInfo.attachments.find(t => t.name === "web-views.txt")?.body ?? "").split("\n");

    const url = site.urlOf("One");
    const guest = lines.find(t => t.startsWith("guest connected=true ") && t.includes(` url=${url} `)) ?? "";
    const id = /contents=(\d+)/u.exec(guest)?.[1] ?? "none";
    expect([id, lines.some(t => t.startsWith(`contents ${id} type=webview url=${url} `))]).toEqual([expect.stringMatching(/^\d+$/u), true]);
  }
  finally {
    await site.closeAsync();
  }
});
