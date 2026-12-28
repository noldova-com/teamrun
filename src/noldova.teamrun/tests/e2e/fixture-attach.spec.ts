/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { type Page, expect } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { HiddenPage } from "./fixtures/hidden-page.ts";
import { LinkedSite } from "./fixtures/linked-site.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";
import { WindowLeave } from "./fixtures/window-leave.ts";

test("reads a window's tree at teardown at once after the window refused a navigation, which Playwright otherwise waits on until the snapshot's limit",
  async ({ app }, testInfo) => {
    const address = await WindowLeave.refuseAsync(app);

    await app.attachAsync(testInfo, false);
    const tree = String(testInfo.attachments.find(t => t.name === "window-0.txt")?.body ?? "");

    expect([tree.split("\n")[0], tree.includes("button \"Settings\""), tree.includes("TimeoutError")]).toEqual([address, true, false]);
  });

test("reads the main window's tree for a test's own snapshot at once after the window refused a navigation", async ({ app }, testInfo) => {
  await WindowLeave.refuseAsync(app);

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

test("takes a picture of the window and the page that shows, and only the tree of a page behind another tab, which never gives a picture", async ({ app }, testInfo) => {
  const page = await app.openChatAsync();
  const site = await LinkedSite.startAsync();
  try {
    await app.nameLocalSitesAsync(site.origin);
    await site.openFirstAsync(page);
    for (const step of LinkedSite.STEPS.slice(0, 1)) {
      await site.pressAsync(app.electronApp, step);
      await site.expectShownAsync(app.electronApp, page, step.to, LinkedSite.openedNameOf(step));
    }

    await app.attachAsync(testInfo, false);
    const names = testInfo.attachments.map(t => t.name);
    const trees = testInfo.attachments.filter(t => /^window-\d+\.txt$/u.test(t.name)).map(t => {
      const [address, ...tree] = String(t.body).split("\n");
      const known = ["button \"Settings\"", "heading \"One\"", "heading \"Two\""].filter(u => tree.join("\n").includes(u));
      return [address, names.includes(t.name.replace(".txt", "")), known];
    });

    expect(trees).toEqual(expect.arrayContaining([[page.url(), true, ["button \"Settings\""]], [site.urlOf("Two"), true, ["heading \"Two\""]],
      [`${site.urlOf("One")} ${HiddenPage.NOTE}`, false, ["heading \"One\""]]]));
    expect(trees.length).toBe(3);
  }
  finally {
    await site.closeAsync();
  }
});

test("tells a hidden page and the app's window apart while another page doesn't answer", async ({ app }) => {
  const page = await app.openChatAsync();
  const site = await LinkedSite.startAsync();
  try {
    await app.nameLocalSitesAsync(site.origin);
    await site.openFirstAsync(page);
    for (const step of LinkedSite.STEPS.slice(0, 1)) {
      await site.pressAsync(app.electronApp, step);
      await site.expectShownAsync(app.electronApp, page, step.to, LinkedSite.openedNameOf(step));
    }
    const pageOf = (title: string): Page => {
      const found = app.electronApp.windows().find(t => t.url() === site.urlOf(title));
      if (Object.isUndefined(found))
        throw new Error(`No page shows ${site.urlOf(title)}.`);
      return found;
    };
    const silent = pageOf("Two");
    const session = await app.electronApp.context().newCDPSession(silent);
    const seen: (boolean | null)[] = [];
    let answer: Promise<unknown> = Promise.resolve();
    try {
      await session.send("Debugger.enable");
      const paused = new Promise<boolean>(resolve => session.once("Debugger.paused", () => resolve(true)));
      answer = silent.evaluate("debugger; 'answered'").catch((error: unknown) => String(error));
      seen.push(await TeamRunApp.withinAsync(paused, 10_000, null));
      for (const asked of [pageOf("One"), page])
        seen.push(await TeamRunApp.withinAsync(HiddenPage.isHiddenAsync(app.electronApp, asked), 10_000, null));
    }
    finally {
      await session.detach();
    }

    expect([...seen, await answer]).toEqual([true, true, false, "answered"]);
  }
  finally {
    await site.closeAsync();
  }
});

test("attaches each composer's draft, whether it may send, and the stored messages for a test that failed, and neither for one that passed", async ({ app }, testInfo) => {
  const page = await app.openChatAsync();
  await app.sendAsync("First message.");
  const field = page.getByRole("combobox", { name: "Message", exact: true });
  await field.fill("A draft that stays.");
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeEnabled();

  await app.attachAsync(testInfo, false);
  const passed = testInfo.attachments.map(t => t.name);
  await app.attachAsync(testInfo, true);
  const read = (name: string): string => String(testInfo.attachments.find(t => t.name === name)?.body ?? "");

  const composer = read("composers-0.txt");
  expect([passed.includes("composers-0.txt"), passed.includes("messages.txt")]).toEqual([false, false]);
  expect([composer.includes("\"text\":\"A draft that stays.\""), composer.includes("\"isSendDisabled\":false"), composer.includes("\"isReadOnly\":false"),
    composer.includes("\"sendHolds\":\"\"")]).toEqual([true, true, true, true]);
  expect([read("messages.txt").startsWith("chats: 0 "), read("messages.txt").includes("First message.")]).toEqual([true, true]);
});

test("attaches the frames the window drew before and after its picture for a test that failed, and says when it drew none", async ({ app }, testInfo) => {
  const page = await app.openChatAsync();
  const window = await app.electronApp.browserWindow(page);
  const framesAsync = async (): Promise<readonly boolean[]> => {
    await app.attachAsync(testInfo, true);
    const body = String(testInfo.attachments.filter(t => t.name === "frames-0.txt").at(-1)?.body ?? "");
    return [...body.matchAll(/^(?:before|after) its picture: .*"frames":(\d+).*"isVisible":(true|false)/gm)].flatMap(t => [Number(t[1]) > 0, t[2] === "true"]);
  };

  await app.attachAsync(testInfo, false);
  const passed = testInfo.attachments.some(t => t.name === "frames-0.txt");
  const shown = await framesAsync();
  await window.evaluate(t => t.hide());
  await page.evaluate(() => {
    globalThis.requestAnimationFrame = (): number => 0;
  });
  const stopped = await framesAsync();

  expect([passed, shown, stopped]).toEqual([false, [true, true, true, true], [false, false, false, false]]);
});

test("attaches the split Send button's state for a test that failed while a reply runs", async ({ app }, testInfo) => {
  const page = await app.openChatAsync();
  const working = "Renaming the parser's methods across the project.";
  await app.sendAsync(`${CodexDouble.HOLD_PREFIX}${working}`);
  await expect(page.locator("nol-teamrun-history-message").filter({ has: page.getByText(working, { exact: true }) })).toHaveCount(1, { timeout: 60_000 });
  await app.composer.fill("A message for after it.");
  await expect(page.locator(".nol-teamrun-composer-deliver .nol-split-text-button-main")).toBeEnabled();

  await app.attachAsync(testInfo, true);
  await page.locator(".nol-teamrun-composer-stop").click();

  const composer = String(testInfo.attachments.find(t => t.name === "composers-0.txt")?.body ?? "");
  expect([composer.includes("\"isDeliverDisabled\":false"), composer.includes("\"isSendDisabled\":null")]).toEqual([true, true]);
  await expect(page.locator(".nol-teamrun-composer-stop")).toHaveCount(0, { timeout: 60_000 });
});
