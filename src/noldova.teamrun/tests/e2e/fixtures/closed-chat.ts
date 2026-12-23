/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

import "@noldova/context.core";
import { type Locator, type Page, expect } from "playwright/test";

import { CodexDouble } from "./codex-double.ts";
import { RunningCommand } from "./running-command.ts";
import { TeamRunApp } from "./teamrun-app.fixture.ts";

declare global {
  var closedHistories: WeakRef<Element>[];
}

export class ClosedChat {
  private static readonly ANSWER: string = "An answer to let go of";
  private static readonly FOLDER: string = "site";
  private static readonly MODEL_LIST: string = "model/list";
  private static readonly PROJECT_ID: RegExp = /"id":"([0-9a-f-]{36})"/u;
  private static readonly SCENE: string = "scene.json";
  private static readonly TITLE: string = "Long history";

  private readonly app: TeamRunApp;
  private readonly page: Page;
  private readonly panel: Locator;
  private readonly refresh: Locator;
  private withheldAtRefresh: number = 0;

  private constructor(app: TeamRunApp, page: Page) {
    this.app = app;
    this.page = page;
    this.panel = page.getByRole("tabpanel", { name: ClosedChat.TITLE, exact: true });
    this.refresh = page.locator(".nol-teamrun-refresh-models");
  }

  public static async openAsync(app: TeamRunApp): Promise<ClosedChat> {
    ClosedChat.writeScene(app, []);
    const chat = new ClosedChat(app, await app.openChatAsync({ [CodexDouble.SCENE_VARIABLE]: ClosedChat.sceneOf(app) }));
    await chat.showAsync();
    await chat.trackHistoryAsync();
    return chat;
  }

  public async waitForModelsAsync(): Promise<void> {
    await this.panel.locator(".nol-teamrun-composer-picker").filter({ visible: true }).click();
    ClosedChat.writeScene(this.app, [ClosedChat.MODEL_LIST]);
    await expect.poll(() => this.isRefreshWithheldAsync(this.refresh), { message: "the refresh's model list is withheld", ...TeamRunApp.pollOf(30_000) }).toBe(true);
    await this.page.keyboard.press("Escape");
    await expect(this.panel.locator(".nol-teamrun-composer-loading").filter({ hasText: "Loading models…" })).toHaveCount(1);
  }

  public async cancelWhileRefreshingAsync(): Promise<void> {
    await this.panel.getByRole("button", { name: "Add chat member", exact: true }).click();
    await this.page.locator("button[nol-menu-item]").filter({ hasText: "Codex" }).click();
    await expect(this.panel.locator(".nol-teamrun-member").filter({ visible: true })).toHaveCount(1);
    await this.app.composer.fill("@Codex ");
    await this.panel.locator(".nol-teamrun-composer-picker").filter({ visible: true }).click();
    await this.page.locator(".nol-teamrun-edit-teammate").click();
    const form = this.page.locator("#nol-teamrun-teammate-form");
    const refresh = form.locator(".nol-teamrun-refresh");
    await expect(refresh).toBeEnabled();
    ClosedChat.writeScene(this.app, [ClosedChat.MODEL_LIST]);
    await expect.poll(() => this.isRefreshWithheldAsync(refresh), { message: "the dialog's model list is withheld", ...TeamRunApp.pollOf(30_000) }).toBe(true);
    await this.page.locator(".nol-teamrun-cancel").filter({ visible: true }).click();
    await expect(form).toHaveCount(0);
    await this.app.composer.clear();
  }

  public async closeAsync(): Promise<void> {
    const tab = TeamRunApp.tabOf(this.page, ClosedChat.TITLE);
    await RunningCommand.closeTabAsync(tab, ClosedChat.TITLE);
    await expect(tab).toHaveCount(0);
  }

  public async openAnotherMenuAsync(): Promise<void> {
    await this.page.locator(".nol-teamrun-composer-picker").filter({ visible: true }).click();
    await expect(this.refresh).toBeVisible();
    await this.page.keyboard.press("Escape");
    await expect(this.refresh).toHaveCount(0);
  }

  public async expectHistoryCollectedAsync(): Promise<void> {
    await expect.poll(() => this.countHistoriesAsync(), { message: "the closed chat's histories still in memory", ...TeamRunApp.pollOf(5_000) }).toBe(0);
  }

  private static sceneOf(app: TeamRunApp): string {
    return path.join(app.work, ClosedChat.SCENE);
  }

  private static writeScene(app: TeamRunApp, unanswered: readonly string[]): void {
    const file = ClosedChat.sceneOf(app);
    writeFileSync(`${file}.tmp`, JSON.stringify({ unanswered }));
    renameSync(`${file}.tmp`, file);
  }

  private async showAsync(): Promise<void> {
    const folder = path.join(this.app.work, ClosedChat.FOLDER);
    mkdirSync(folder);
    const opened = this.app.run(["teamrun", "open-folder", folder, "--json"]);
    const projectId = ClosedChat.PROJECT_ID.exec(opened)?.[1];
    expect(projectId, opened).toBeDefined();
    this.app.run(["teamrun", "new-chat", String(projectId), "--title", ClosedChat.TITLE, "--json"]);
    await this.page.getByRole("treeitem", { name: ClosedChat.TITLE }).first().click({ timeout: 60_000 });
    await expect(this.panel.getByRole("combobox", { name: "Message", exact: true })).toBeEditable({ timeout: 60_000 });
    await this.app.sendAsync(`${CodexDouble.REPLY_PREFIX}${ClosedChat.ANSWER}`);
    await expect(this.panel.getByText(ClosedChat.ANSWER, { exact: true })).toBeVisible({ timeout: 60_000 });
    await expect(this.panel.getByRole("button", { name: "Send", exact: true })).toBeVisible({ timeout: 60_000 });
  }

  private async trackHistoryAsync(): Promise<void> {
    const tracked = await this.panel.locator("nol-teamrun-history").filter({ visible: true }).evaluateAll(t => {
      globalThis.closedHistories = t.map(u => new WeakRef(u));
      return t.length;
    });
    expect(tracked).toBe(1);
  }

  private async isRefreshWithheldAsync(refresh: Locator): Promise<boolean> {
    if (await refresh.isEnabled()) {
      this.withheldAtRefresh = this.countWithheld();
      await refresh.click();
    }
    return this.countWithheld() > this.withheldAtRefresh && await refresh.isDisabled();
  }

  private countWithheld(): number {
    return readFileSync(this.app.codexLog, "utf8").split(`${CodexDouble.UNANSWERED_PREFIX}${ClosedChat.MODEL_LIST}\n`).length - 1;
  }

  private async countHistoriesAsync(): Promise<number> {
    await this.page.requestGC();
    return this.page.evaluate(() => globalThis.closedHistories.filter(t => !Object.isUndefined(t.deref())).length);
  }
}
