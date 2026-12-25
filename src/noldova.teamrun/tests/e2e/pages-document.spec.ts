/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { expect } from "playwright/test";

import { CodexDouble } from "./fixtures/codex-double.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

type SandboxLeave = string;

declare global {
  var sandboxLeave: SandboxLeave | undefined;
}

const SANDBOX_PAGE = [
  "<!doctype html><title>Sandbox</title><pre id=\"out\">{}</pre><script>",
  "const seen = {}; const violations = []; const port = location.port;",
  "const addresses = { ownPage: location.href.split('#')[0], otherPage: 'http://127.0.0.1:' + port + '/pages/other', file: 'file:///etc/hosts',",
  "  frame: 'https://example.com', image: 'https://example.com/x.png', script: 'https://example.com/x.js', style: 'https://example.com/x.css' };",
  "const matches = (blocked, address) => blocked === address || (blocked.length > 0 && !/^https?:/u.test(blocked) && address.startsWith(blocked));",
  "const show = () => {",
  "  seen.violations = Object.fromEntries(Object.entries(addresses).map(([name, address]) => [name,",
  "    violations.filter(t => matches(t.blockedURI, address)).map(t => t.effectiveDirective).join(' ')]));",
  "  document.getElementById('out').textContent = JSON.stringify(seen);",
  "};",
  "const settle = (name, run) => Promise.resolve().then(run).then(() => { seen[name] = 'allowed'; }, () => { seen[name] = 'refused'; }).then(show);",
  "const load = (name, element, attribute, url) => new Promise((resolve, reject) => {",
  "  element.addEventListener('load', resolve); element.addEventListener('error', reject); element[attribute] = url; document.body.append(element);",
  "}).then(() => { seen[name] = 'allowed'; }, () => { seen[name] = 'refused'; }).then(show);",
  "document.addEventListener('securitypolicyviolation', t => { violations.push(t); show(); });",
  "document.body.append(Object.assign(document.createElement('iframe'), { src: addresses.frame + '/' }));",
  "Promise.all([",
  "  settle('ownPage', () => fetch(addresses.ownPage, { mode: 'no-cors' })),",
  "  settle('otherPage', () => fetch(addresses.otherPage, { mode: 'no-cors' })),",
  "  settle('file', () => fetch(addresses.file, { mode: 'no-cors' })),",
  "  settle('storage', () => localStorage.length),",
  "  settle('cookie', () => { document.cookie = 'a=1'; }),",
  "  settle('indexedDb', () => indexedDB.open('pages')),",
  "  settle('topLevel', () => { seen.isTopLevel = window.top === window && window.parent === window && window.opener === null; }),",
  "  load('image', new Image(), 'src', addresses.image),",
  "  load('script', document.createElement('script'), 'src', addresses.script),",
  "  load('style', Object.assign(document.createElement('link'), { rel: 'stylesheet' }), 'href', addresses.style)",
  "]);",
  "</script>"
].join("\n");

test("a page a teammate shows opens as its own document with the page in its view, the teammate's edit and a show again of the page each show there as its next version, "
  + "and the page's sandbox refuses it its own address, other pages, files, storage, other sources and leaving its address, and runs it at the top level with no opener",
  async ({ app }, testInfo) => {
    const page = await app.openChatAsync();
    await app.recordPageViewsAsync();
    const folder = path.join(app.work, "site");
    mkdirSync(folder);
    writeFileSync(path.join(folder, "options.html"), "<!doctype html><title>Options</title><h1>Draft</h1>");
    const created = app.run(["teamrun", "new-chat", app.openFolder(folder), "--title", "Onboarding", "--json"]);
    const chatId = /"id":"([0-9a-f-]{36})"/.exec(created)?.[1];
    expect(chatId, created).toBeDefined();
    await page.getByRole("treeitem", { name: /Onboarding/ }).first().click({ timeout: 60_000 });
    const panel = page.getByRole("tabpanel", { name: "Onboarding", exact: true });
    await expect(panel.getByRole("combobox", { name: "Message", exact: true })).toBeEditable({ timeout: 60_000 });
    const shownText = (): Promise<readonly string[]> => app.readPagesAsync("document.body.innerText");

    await app.submitAsync(`${CodexDouble.PAGE_PREFIX}options.html`);

    await expect(page.getByRole("tab", { name: CodexDouble.PAGE_TITLE, exact: true })).toBeVisible({ timeout: 60_000 });
    const pageDocument = page.locator("nol-teamrun-page-document");
    await expect(pageDocument.locator(".nol-teamrun-page-name")).toHaveText(CodexDouble.PAGE_TITLE);
    await expect(pageDocument.locator(".nol-teamrun-page-authors")).toHaveText(/^v1 · Made by \S/u);
    await expect.poll(shownText, TeamRunApp.pollOf(60_000)).toEqual(["Draft"]);
    await testInfo.attach("page-document", { body: await page.screenshot(), contentType: "image/png" });

    await TeamRunApp.showTabAsync(page, "Onboarding");
    await expect(panel.getByRole("combobox", { name: "Message", exact: true })).toBeEditable();
    await app.sendAsync(`${CodexDouble.EDIT_PAGE_PREFIX}Draft => Final`);

    await TeamRunApp.showTabAsync(page, CodexDouble.PAGE_TITLE);
    await expect(pageDocument.locator(".nol-teamrun-page-bar-message")).toHaveText(/^\S.* updated this page to v2 just now\.$/u, { timeout: 60_000 });
    await expect(pageDocument.locator(".nol-teamrun-page-authors")).toHaveText(/^v2 · Made by \S/u);
    await expect.poll(shownText, TeamRunApp.pollOf(60_000)).toEqual(["Final"]);
    await testInfo.attach("page-updated", { body: await page.screenshot(), contentType: "image/png" });

    writeFileSync(path.join(folder, "options.html"), "<!doctype html><title>Options</title><h1>Shown again</h1>");
    await TeamRunApp.showTabAsync(page, "Onboarding");
    await expect(panel.getByRole("combobox", { name: "Message", exact: true })).toBeEditable();
    await app.submitAsync(`${CodexDouble.RESHOW_PAGE_PREFIX}options.html`);

    await TeamRunApp.showTabAsync(page, CodexDouble.PAGE_TITLE);
    await expect(pageDocument.locator(".nol-teamrun-page-bar-message")).toHaveText(/^\S.* updated this page to v3 just now\.$/u, { timeout: 60_000 });
    await expect.poll(shownText, TeamRunApp.pollOf(60_000)).toEqual(["Shown again"]);

    writeFileSync(path.join(folder, "sandbox.html"), SANDBOX_PAGE);
    await TeamRunApp.showTabAsync(page, "Onboarding");
    await expect(panel.getByRole("combobox", { name: "Message", exact: true })).toBeEditable();
    await app.submitAsync(`${CodexDouble.PAGE_PREFIX}sandbox.html`);
    const sandboxText = (): Promise<string> => app.electronApp.evaluate(async ({ webContents }) => String(await webContents.getAllWebContents()
      .find(t => t.getTitle() === "Sandbox" && !t.isLoading())?.executeJavaScript("document.getElementById('out').textContent") ?? "{}"));
    const seen = async (): Promise<unknown> => JSON.parse(await sandboxText());
    await expect.poll(seen, TeamRunApp.pollOf(60_000)).toEqual({
      ownPage: "refused", otherPage: "refused", file: "refused", storage: "refused", cookie: "refused", indexedDb: "refused",
      topLevel: "allowed", isTopLevel: true, image: "refused", script: "refused", style: "refused", violations: {
        ownPage: "connect-src", otherPage: "connect-src", file: "connect-src", frame: "frame-src", image: "img-src", script: "script-src-elem",
        style: "style-src-elem"
      }
    });
    const address = await app.electronApp.evaluate(({ webContents }) => webContents.getAllWebContents().find(t => t.getTitle() === "Sandbox")?.getURL() ?? "");
    await app.electronApp.evaluate(({ webContents }, shown) => {
      const contents = webContents.getAllWebContents().find(t => t.getURL() === shown);
      globalThis.sandboxLeave = contents?.getURL() ?? "no page";
      contents?.on("will-frame-navigate", event => {
        if (event.isMainFrame && event.url === "https://example.com/")
          globalThis.sandboxLeave = event.defaultPrevented ? "refused" : "allowed";
      });
      void contents?.executeJavaScript("location.href = 'https://example.com/'; true").then(undefined, () => {
        globalThis.sandboxLeave = "unreachable";
      });
    }, address);
    const leave = (): Promise<string> => app.electronApp.evaluate(() => String(globalThis.sandboxLeave));
    const kept = (): Promise<string[]> => app.electronApp.evaluate(async ({ webContents }) => {
      const contents = webContents.getAllWebContents().find(t => t.getTitle() === "Sandbox");
      return [contents?.getURL() ?? "", String(await contents?.executeJavaScript("location.href") ?? "")];
    });

    expect(address).toMatch(/^http:\/\/127\.0\.0\.1:\d+\//u);
    await expect.poll(leave, TeamRunApp.pollOf(30_000)).toBe("refused");
    await expect.poll(kept, TeamRunApp.pollOf(30_000)).toEqual([address, address]);
    expect(app.unexpectedFailures).toEqual([]);
  });

test("a page with a picture for each theme, named beside its file, draws the light one in the light theme and the dark one in the dark theme", async ({ app }, testInfo) => {
  const page = await app.openChatAsync();
  const folder = path.join(app.work, "site");
  mkdirSync(folder);
  const drawPicture = (name: string, color: string): void =>
    writeFileSync(path.join(folder, `${name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="${color}"/></svg>`);
  drawPicture("row", "#ff0000");
  drawPicture("row-dark", "#0000ff");
  writeFileSync(path.join(folder, "pictures.html"), "<!doctype html><title>Pictures</title><style>:root { color-scheme: light dark; background: Canvas }</style>"
    + "<picture><source srcset=\"row-dark.svg\" media=\"(prefers-color-scheme: dark)\"><img src=\"row.svg\" alt=\"The row\"></picture>");
  const created = app.run(["teamrun", "new-chat", app.openFolder(folder), "--title", "Onboarding", "--json"]);
  const chatId = /"id":"([0-9a-f-]{36})"/.exec(created)?.[1];
  expect(chatId, created).toBeDefined();
  await page.getByRole("treeitem", { name: /Onboarding/ }).first().click({ timeout: 60_000 });
  await expect(page.getByRole("tabpanel", { name: "Onboarding", exact: true }).getByRole("combobox", { name: "Message", exact: true })).toBeEditable({ timeout: 60_000 });
  await app.submitAsync(`${CodexDouble.PAGE_PREFIX}pictures.html`);
  const drawIn = (theme: string): Promise<void> => app.electronApp.evaluate(async ({ webContents }, value) => {
    const contents = webContents.getAllWebContents().find(t => t.getTitle() === "Pictures" && !t.isLoading());
    if (contents?.debugger.isAttached() === false)
      contents.debugger.attach("1.3");
    await contents?.debugger.sendCommand("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value }] });
  }, theme);
  const drawn = (): Promise<string> => app.electronApp.evaluate(async ({ webContents }) => String(await webContents.getAllWebContents()
    .find(t => t.getTitle() === "Pictures" && !t.isLoading())?.executeJavaScript(`(() => {
      const picture = document.querySelector("img");
      if (!picture.complete || picture.naturalWidth === 0)
        return "no picture";
      const context = document.createElement("canvas").getContext("2d");
      context.drawImage(picture, 0, 0);
      return [...context.getImageData(40, 40, 1, 1).data].join();
    })()`) ?? "no page"));

  await expect.poll(drawn, TeamRunApp.pollOf(60_000)).not.toBe("no page");
  await drawIn("light");
  await expect.poll(drawn, TeamRunApp.pollOf(30_000)).toBe("255,0,0,255");
  await drawIn("dark");

  await expect.poll(drawn, TeamRunApp.pollOf(30_000)).toBe("0,0,255,255");
  await testInfo.attach("page-dark-picture", { body: await page.screenshot(), contentType: "image/png" });
  expect(app.unexpectedFailures).toEqual([]);
});

test("a page that stops answering is covered and comes back as it was once it answers, and Reload starts a hanging one afresh", async ({ app }, testInfo) => {
  const page = await app.openChatAsync();
  const folder = path.join(app.work, "site");
  mkdirSync(folder);
  writeFileSync(path.join(folder, "options.html"), "<!doctype html><title>Options</title><h1>Draft</h1>");
  const created = app.run(["teamrun", "new-chat", app.openFolder(folder), "--title", "Onboarding", "--json"]);
  expect(created).toMatch(/"id":"[0-9a-f-]{36}"/);
  await page.getByRole("treeitem", { name: /Onboarding/ }).first().click({ timeout: 60_000 });
  const panel = page.getByRole("tabpanel", { name: "Onboarding", exact: true });
  await expect(panel.getByRole("combobox", { name: "Message", exact: true })).toBeEditable({ timeout: 60_000 });
  await app.submitAsync(`${CodexDouble.PAGE_PREFIX}options.html`);
  await expect(page.getByRole("tab", { name: CodexDouble.PAGE_TITLE, exact: true })).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => app.readPagesAsync("document.body.innerText"), TeamRunApp.pollOf(60_000)).toEqual(["Draft"]);
  await app.readPagesAsync("document.body.append('Kept'); true");
  const cover = page.locator("nol-teamrun-page-document .nol-teamrun-page-state-heading");
  await expect(cover).toHaveCount(0);

  await app.stopPagesAsync();
  await expect(cover).toHaveText("This page stopped responding", { timeout: 60_000 });
  await testInfo.attach("page-stopped", { body: await page.screenshot(), contentType: "image/png" });
  await app.releasePagesAsync();

  await expect(cover).toHaveCount(0, { timeout: 60_000 });
  await expect(page.locator("nol-teamrun-page-document .nol-teamrun-page-view")).toBeVisible();
  expect(await app.readPagesAsync("document.body.innerText")).toEqual([expect.stringMatching(/^Draft\s*Kept$/u)]);

  await app.stopPagesAsync();
  await expect(cover).toHaveText("This page stopped responding", { timeout: 60_000 });
  await page.locator("nol-teamrun-page-document button[data-action=\"restart\"]").click();
  await expect(cover).toHaveCount(0, { timeout: 60_000 });
  await expect.poll(() => app.readPagesAsync("document.body.innerText"), TeamRunApp.pollOf(60_000)).toEqual(["Draft"]);
  expect(app.unexpectedFailures).toEqual([]);
});
