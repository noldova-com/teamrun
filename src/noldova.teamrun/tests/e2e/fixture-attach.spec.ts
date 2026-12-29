/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { type Page, type TestInfo, expect } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { DrawnFrames } from "./fixtures/drawn-frames.ts";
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

const drawAsync = (page: Page, frames: number): Promise<void> => page.evaluate(limit => {
  const drawn = new Map<FrameRequestCallback, number>();
  globalThis.requestAnimationFrame = (callback): number => {
    const count = drawn.get(callback) ?? 0;
    if (count < limit) {
      drawn.set(callback, count + 1);
      setTimeout(() => callback(performance.now()));
    }
    return 0;
  };
}, frames);

test("attaches the frames a failed test's window drew right before its picture and right after it, each under its own name", async ({ app }, testInfo) => {
  const page = await app.openChatAsync();
  await drawAsync(page, 3);
  const shootAsync = page.screenshot.bind(page);
  page.screenshot = async (options): Promise<Buffer> => {
    const shot = await shootAsync(options);
    await drawAsync(page, 5);
    return shot;
  };

  await app.attachAsync(testInfo, true);

  const lines = String(testInfo.attachments.find(t => t.name === "frames-0.txt")?.body ?? "").split("\n");
  expect(lines).toEqual([expect.stringMatching(/^before its picture: \{"frames":3,"window":\{"isVisible":true,/u), expect.stringMatching(/^after its picture: \{"frames":5,"window":\{"isVisible":true,/u)]);
});

test("says that a window which still answers draws nothing, and whether it is visible", async ({ app }, testInfo) => {
  const page = await app.openChatAsync();
  const window = await app.electronApp.browserWindow(page);
  const readAsync = async (): Promise<readonly (readonly [boolean, string | undefined])[]> => {
    await app.attachAsync(testInfo, true);
    const body = String(testInfo.attachments.filter(t => t.name === "frames-0.txt").at(-1)?.body ?? "");
    return [...body.matchAll(/^(?:before|after) its picture: \{"frames":(\d+),"window":\{"isVisible":(true|false),/gmu)].map(t => [Number(t[1]) > 0, t[2]]);
  };

  const shown = await readAsync();
  const shot = await page.screenshot();
  page.screenshot = (): Promise<Buffer> => Promise.resolve(shot);
  await window.evaluate(t => t.hide());
  await page.evaluate(() => {
    globalThis.requestAnimationFrame = (): number => 0;
  });
  const stopped = await readAsync();

  expect([shown, stopped]).toEqual([[[true, "true"], [true, "true"]], [[false, "false"], [false, "false"]]]);
});

test("says when a window's picture failed or none was taken", () => {
  expect([DrawnFrames.describe("0", "2", false), DrawnFrames.describe("0", null, false)])
    .toEqual(["before a picture that failed: 0\nafter a picture that failed: 2", "without a picture: 0"]);
});

test("stops counting frames at one limit for all windows when none of them answers", async ({ app }) => {
  const page = await app.openChatAsync();
  const session = await app.electronApp.context().newCDPSession(page);
  const frames = new DrawnFrames(app.electronApp, 1_000);
  const counted: string[] = [];
  let answer: Promise<unknown> = Promise.resolve();
  let took = 0;
  try {
    await session.send("Debugger.enable");
    const paused = new Promise<boolean>(resolve => session.once("Debugger.paused", () => resolve(true)));
    answer = page.evaluate("debugger; 'answered'").catch((error: unknown) => String(error));
    expect(await TeamRunApp.withinAsync(paused, 10_000, false)).toBe(true);
    const began = performance.now();
    for (let window = 0; window < 5; window++)
      counted.push(await frames.countAsync(page));
    took = performance.now() - began;
  }
  finally {
    await session.detach();
  }

  expect(counted).toEqual(Array.from({ length: 5 }, () => "not counted, as counting took over 1000 ms for all windows"));
  expect(took).toBeLessThan(2_000);
  expect(await answer).toBe("answered");
});

const infoOf = (testInfo: TestInfo, status: TestInfo["status"], expectedStatus: TestInfo["expectedStatus"], attached: string[]): TestInfo => {
  const info: TestInfo = Object.create(testInfo);
  return Object.assign(info, {
    status,
    expectedStatus,
    attach: (name: string): Promise<void> => {
      attached.push(name);
      return name.startsWith("frames-") ? Promise.reject(new Error("The report couldn't be written.")) : Promise.resolve();
    }
  });
};

test("counts no frames for a test that passed its own checks where a failure is expected", async ({}, testInfo) => {
  const attached: string[] = [];

  await new TeamRunApp().runAsync(infoOf(testInfo, "passed", "failed", attached), async app => void await app.openChatAsync());

  expect([attached.includes("composers-0.txt"), attached.includes("frames-0.txt")]).toEqual([true, false]);
});

test("keeps a test's own error and the rest of what it attaches when the frames can't be attached", async ({}, testInfo) => {
  const attached: string[] = [];

  const run = new TeamRunApp().runAsync(infoOf(testInfo, "passed", "passed", attached), async app => {
    await app.openChatAsync();
    throw new Error("The test's own error.");
  });

  await expect(run).rejects.toThrow("The test's own error.");
  expect(attached.filter(t => ["frames-0.txt", "composers-0.txt", "messages.txt"].includes(t))).toEqual(["frames-0.txt", "composers-0.txt", "messages.txt"]);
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
