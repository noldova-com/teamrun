/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readFileSync } from "node:fs";

import { expect, type Locator } from "playwright/test";

import { BrowserPageKeys } from "./fixtures/browser-page-keys.ts";
import { BrowserPageSites } from "./fixtures/browser-page-sites.ts";
import { CodexDouble } from "./fixtures/codex-double.ts";
import { EnterSeen } from "./fixtures/enter-seen.ts";
import { LocalServer } from "./fixtures/local-server.ts";
import { PermissionStep } from "./fixtures/permission-step.ts";
import { PointerPlace } from "./fixtures/pointer-place.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const SNAPSHOT: string = "browser_snapshot";
const CLOSE_PANEL: string = "teamrun_close_panel";
const VIEW_CLOSED: string = "browser.viewClosed";
const PAGE_NOT_CHANGED: string = "Browser page:";

test("a teammate's Browser call, asked from the message box, opens the chat's page as a document with its tab and reaches it, and the chat's message box is empty again", async ({ app }, testInfo) => {
  const page = await app.openChatAsync();

  await app.submitAsync(`${CodexDouble.BROWSER_PREFIX}${SNAPSHOT}`);

  await expect(page.getByRole("tab", { name: "New tab", exact: true })).toBeVisible({ timeout: 60_000 });
  const answer = (): string => existsSync(app.codexLog) ? readFileSync(app.codexLog, "utf8").split("\n").find(t => t.includes(` ${SNAPSHOT}: `)) ?? "" : "";
  await expect.poll(answer, TeamRunApp.pollOf(60_000)).not.toBe("");
  await testInfo.attach("chat-page", { body: await page.screenshot(), contentType: "image/png" });
  expect([answer().includes(VIEW_CLOSED), answer().includes('"isError":true'), answer().includes('"isError":false')]).toEqual([false, false, true]);
  expect(app.unexpectedFailures.filter(t => t.includes(VIEW_CLOSED) || t.includes(PAGE_NOT_CHANGED))).toEqual([]);
  await page.getByRole("tree").locator(".nol-teamrun-conversation-row[aria-selected='true'] .nol-teamrun-conversation-title").click();
  await expect(app.composer).toHaveValue("");
  await expect(app.composer).toBeEditable();
});

test("a teammate closes its chat's Browser page, closing it again changes nothing, and its next Browser call opens the page again", async ({ app }) => {
  const page = await app.openChatAsync();
  const tab = page.getByRole("tab", { name: "New tab", exact: true });
  const answers = (tool: string): readonly string[] => existsSync(app.codexLog) ? readFileSync(app.codexLog, "utf8").split("\n").filter(t => t.includes(` ${tool}: `)) : [];
  await app.submitAsync(`${CodexDouble.BROWSER_PREFIX}${SNAPSHOT}`);
  await expect(tab).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => answers(SNAPSHOT).length, TeamRunApp.pollOf(60_000)).toBe(1);
  const chatId = /"id":"([0-9a-f-]{36})"/u.exec(app.run(["teamrun", "list-chats", "--json"]))?.[1] ?? "";
  const close = `${CodexDouble.BROWSER_PREFIX}${CLOSE_PANEL} ${JSON.stringify({ panel: "Page", chat_id: chatId })}`;
  await page.getByRole("tree").locator(".nol-teamrun-conversation-row[aria-selected='true'] .nol-teamrun-conversation-title").click();

  for (const count of [1, 2]) {
    await app.submitAsync(close);
    await expect.poll(() => answers(CLOSE_PANEL).map(t => t.includes('"isError":false')), TeamRunApp.pollOf(60_000)).toEqual(new Array(count).fill(true));
    await expect(tab).toHaveCount(0);
  }
  await app.submitAsync(`${CodexDouble.BROWSER_PREFIX}${SNAPSHOT}`);

  await expect(tab).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => answers(SNAPSHOT).map(t => t.includes('"isError":false')), TeamRunApp.pollOf(60_000)).toEqual([true, true]);
  expect(app.unexpectedFailures.filter(t => t.includes(VIEW_CLOSED) || t.includes(PAGE_NOT_CHANGED))).toEqual([]);
});

test("a teammate opens a site on this computer without a card at Low risk, reads it and fills its form after the person allows each change, and the site gets the form", async ({ app }, testInfo) => {
  const received: string[] = [];
  const server = await BrowserPageSites.serveFormAsync(received);
  try {
    const port = BrowserPageSites.portOf(server);
    const origin = `http://127.0.0.1:${port}`;
    const page = await app.openChatAsync();
    await app.nameLocalSitesAsync(origin);

    await app.submitAsync(`${CodexDouble.FORM_PREFIX}${origin}/`);

    await expect(page.getByRole("tab", { name: "Order", exact: true })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("Codex is waiting for your answer", { exact: true }).and(page.locator(".nol-browser-agent-bar-message")))
      .toBeVisible({ timeout: 60_000 });
    await page.getByRole("tree").locator(".nol-teamrun-conversation-row[aria-selected='true'] .nol-teamrun-conversation-title").click();
    const allowOnce = (title: string): Locator => page.locator("nol-permission-card").filter({ hasText: title }).getByRole("button", { name: "Allow once", exact: true });
    await expect(allowOnce("Type into")).toBeVisible({ timeout: 60_000 });
    await expect(page.locator("nol-permission-card")).toHaveCount(1);
    await expect(page.locator(".nol-teamrun-low-risk-text"))
      .toHaveText(new RegExp(`^Low risk, allowed without asking: .+ opened 127\\.0\\.0\\.1:${port}/`, "u"));
    await allowOnce("Type into").click();
    await expect(allowOnce("Submit a form")).toBeVisible({ timeout: 60_000 });
    expect(received).toEqual([]);
    const clickCard = page.locator("nol-permission-card").filter({ hasText: "Submit a form" });
    await expect(async () => testInfo.attach("click-card", { body: await PointerPlace.shotAsync(clickCard), contentType: "image/png" }))
      .toPass({ timeout: 60_000 });
    await allowOnce("Submit a form").click();
    await expect.poll(() => received, TeamRunApp.pollOf(60_000)).toEqual([`name=${CodexDouble.FORM_NAME}`]);
    const lines = (): string[] => existsSync(app.codexLog) ? readFileSync(app.codexLog, "utf8").split("\n") : [];
    await expect.poll(() => lines().some(t => t.includes(" browser_snapshot: ") && t.includes("Thanks, Ada")), TeamRunApp.pollOf(60_000)).toBe(true);
    expect(received).toEqual([`name=${CodexDouble.FORM_NAME}`]);
    await testInfo.attach("form-sent", { body: await page.screenshot(), contentType: "image/png" });
    const snapshots = lines().filter(t => t.includes(" browser_snapshot: "));
    expect(snapshots[0]?.includes("textbox \\\"Name\\\"")).toBe(true);
    expect(lines().filter(t => / browser_(navigate|type|click): /u.test(t)).map(t => t.includes('"isError":false'))).toEqual([true, true, true]);
    expect(app.unexpectedFailures.filter(t => t.includes(VIEW_CLOSED) || t.includes(PAGE_NOT_CHANGED))).toEqual([]);
  }
  finally {
    await LocalServer.closeAsync(server);
  }
});

test("a teammate's click, key, typing into a password field and submit of the form that holds it each reach the page only after the person allows its card, "
  + "a script's submit asks at medium risk and can't leave for a site not allowed, and a new site asks before it opens", async ({ app }, testInfo) => {
  const events: string[] = [];
  const reached: string[] = [];
  const awayServer = await BrowserPageSites.serveAwayAsync(reached);
  const away = BrowserPageSites.originOf(awayServer);
  const server = await BrowserPageSites.serveSignInAsync(events, away).catch(async (error: unknown) => {
    await LocalServer.closeAsync(awayServer);
    throw error;
  });
  try {
    const origin = BrowserPageSites.originOf(server);
    const page = await app.openChatAsync();
    await app.nameLocalSitesAsync(origin);

    await app.submitAsync(`${CodexDouble.SIGN_IN_PREFIX}${origin}/`);

    await expect(page.getByRole("tab", { name: "Sign in", exact: true })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("Codex is waiting for your answer", { exact: true }).and(page.locator(".nol-browser-agent-bar-message")))
      .toBeVisible({ timeout: 60_000 });
    await page.getByRole("tree").locator(".nol-teamrun-conversation-row[aria-selected='true'] .nol-teamrun-conversation-title").click();
    const cards = page.locator("nol-permission-card");
    const lines = (): string[] => existsSync(app.codexLog) ? readFileSync(app.codexLog, "utf8").split("\n") : [];
    await BrowserPageKeys.recordAsync(app.electronApp, `${origin}/`);
    const steps: readonly PermissionStep[] = [
      new PermissionStep("find", "Type into", "Medium risk", "input:q"),
      new PermissionStep("search", "Submit a form", "Medium risk", "keydown:Enter"),
      new PermissionStep("note", "Click", "Medium risk", "click:note"),
      new PermissionStep("secret", "Type into", "High risk", "input:pw"),
      new PermissionStep("signin", "Submit a form", "High risk", `/sent pw=${CodexDouble.SIGN_IN_SECRET}`),
      new PermissionStep("continue", "Click", "Medium risk", "click:continue")
    ];
    for (const { item, title, risk, event } of steps) {
      for (const answer of ["Deny", "Allow once"]) {
        const card = cards.filter({ hasText: title });
        await expect(card).toBeVisible({ timeout: 60_000 });
        await expect(cards).toHaveCount(1);
        await expect(card.locator(".nol-permission-card-risk")).toContainText(risk);
        await expect(card).not.toContainText(CodexDouble.SIGN_IN_SECRET);
        if (event === "input:pw")
          await expect(card.locator(".nol-permission-card-code")).toContainText(`Text: ${CodexDouble.SIGN_IN_SECRET.length} characters, hidden`);
        expect(events).not.toContain(event);
        if (answer === "Allow once")
          await expect(async () => testInfo.attach(`card-${event}`, { body: await PointerPlace.shotAsync(card), contentType: "image/png" }))
            .toPass({ timeout: 60_000 });
        const answered = await card.getAttribute("data-nol-teamrun-approval");
        expect(answered).toMatch(/.+/u);
        await card.getByRole("button", { name: answer, exact: true }).click();
        await expect(page.locator(`nol-permission-card[data-nol-teamrun-approval="${String(answered)}"]`)).toHaveCount(0, { timeout: 60_000 });
        if (answer === "Deny") {
          await expect
            .poll(() => lines().some(t => t.endsWith(` ${CodexDouble.SIGN_IN_PREFIX}${item} ${CodexDouble.SIGN_IN_DENIED}`)), TeamRunApp.pollOf(60_000))
            .toBe(true);
          expect(events).not.toContain(event);
        }
      }
      await expect.poll(() => events, TeamRunApp.pollOf(60_000)).toContain(event).catch(async (error: unknown) => {
        const seen: unknown = await BrowserPageKeys.readWithinAsync(BrowserPageKeys.readAsync(app.electronApp, `${origin}/`));
        const calls: string[] = lines().filter(t => t.includes(" browser_")).slice(-4).map(t => t.slice(0, 400));
        throw new Error(`${error instanceof Error ? error.message : String(error)}\nWhat the app and the page saw: ${JSON.stringify({ seen, calls, events })}`, { cause: error });
      });
      if (event === "keydown:Enter")
        expect(await BrowserPageKeys.sawEnterAsync(app.electronApp, `${origin}/`)).toEqual(new EnterSeen(true, true));
    }
    const leave = cards.filter({ has: page.getByRole("button", { name: "Allow this site for the workspace", exact: true }) });
    await expect(leave).toBeVisible({ timeout: 60_000 });
    await expect(cards).toHaveCount(1);
    await expect(leave.locator(".nol-permission-card-risk")).toContainText("Medium risk");
    await expect(leave.getByRole("button", { name: "Allow this site for the workspace", exact: true })).toBeVisible();
    await expect(leave.getByRole("button", { name: "Allow once", exact: true })).toHaveCount(0);
    await expect(async () => testInfo.attach("card-new-site", { body: await PointerPlace.shotAsync(leave), contentType: "image/png" }))
      .toPass({ timeout: 60_000 });
    await leave.getByRole("button", { name: "Deny", exact: true }).click();
    await expect
      .poll(() => lines().some(t => t.endsWith(` ${CodexDouble.SIGN_IN_PREFIX}away ${CodexDouble.SIGN_IN_DENIED}`)), TeamRunApp.pollOf(60_000))
      .toBe(true);
    expect([reached, events.filter(t => t.startsWith("/"))]).toEqual([[], [`/sent pw=${CodexDouble.SIGN_IN_SECRET}`]]);
    await expect.poll(() => events, TeamRunApp.pollOf(60_000)).toContain("submit:find");
    await expect.poll(() => lines().some(t => t.includes(" browser_wait_for: ") && t.includes('"isError":false')), TeamRunApp.pollOf(60_000)).toBe(true);
    expect(app.unexpectedFailures.filter(t => t.includes(VIEW_CLOSED) || t.includes(PAGE_NOT_CHANGED))).toEqual([]);
  }
  finally {
    await LocalServer.closeAsync(server);
    await LocalServer.closeAsync(awayServer);
  }
});

test("starts the app with the engine's random local port for each new connection off, whose connect at times fails with ERR_NO_BUFFER_SPACE on Windows", async ({ app }) => {
  await app.startAsync();

  const disabled = await app.electronApp.evaluate(({ app: electron }) => electron.commandLine.getSwitchValue("disable-features"));

  expect(disabled.split(",")).toContain("TcpPortRandomizationWin");
});
