/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFileSync } from "node:fs";
import path from "node:path";

import { type CDPSession, type Locator, type Page, expect } from "playwright/test";

import { CodexDouble } from "./codex-double.ts";
import { RunningCommand } from "./running-command.ts";
import { TeamRunApp } from "./teamrun-app.fixture.ts";

export class BusyChats {
  public static readonly HEAP_PER_STEP: number = 18_000;
  private static readonly COLLECTIONS: number = 3;
  private static readonly OUTPUT_LENGTH: number = 16_000;
  private static readonly OUTPUT_PARTS: number = 4;
  private static readonly ROUNDS: number = 6;
  private static readonly SCENE: string = "busy-chats.json";
  private static readonly STEPS: number = 100;
  private static readonly TITLES: readonly string[] = ["Busy one", "Busy two", "Busy three"];

  private readonly page: Page;
  private readonly session: CDPSession;
  private round: number = 0;

  private constructor(page: Page, session: CDPSession) {
    this.page = page;
    this.session = session;
  }

  public static async openAsync(app: TeamRunApp): Promise<BusyChats> {
    const scene = path.join(app.work, BusyChats.SCENE);
    writeFileSync(scene, JSON.stringify({ turns: BusyChats.turnsOf() }));
    const page = await app.openChatAsync({ [CodexDouble.SCENE_VARIABLE]: scene });
    BusyChats.TITLES.forEach(t => app.run(["teamrun", "new-chat", "--title", t, "--json"]));
    return new BusyChats(page, await page.context().newCDPSession(page));
  }

  public stepsOf(rounds: number): number {
    return rounds * BusyChats.TITLES.length * BusyChats.STEPS;
  }

  public async replyAsync(rounds: number): Promise<void> {
    for (let index = 0; index < rounds; index++) {
      for (const title of BusyChats.TITLES)
        await this.askAsync(title);
      for (const title of BusyChats.TITLES)
        await this.expectAnswerAsync(title);
      this.round++;
    }
  }

  public async closeAsync(): Promise<void> {
    for (const title of BusyChats.TITLES) {
      const tab = TeamRunApp.tabOf(this.page, title);
      await RunningCommand.closeTabAsync(tab, title);
      await expect(tab).toHaveCount(0);
    }
  }

  public async readHeapAsync(): Promise<number> {
    for (let index = 0; index < BusyChats.COLLECTIONS; index++)
      await this.session.send("HeapProfiler.collectGarbage");
    return (await this.session.send("Runtime.getHeapUsage")).usedSize;
  }

  private static turnsOf(): readonly unknown[] {
    return BusyChats.TITLES.flatMap(t => Array.from({ length: BusyChats.ROUNDS }, (_, round) => ({
      asked: BusyChats.askedOf(t, round),
      answer: BusyChats.answerOf(t, round),
      outputParts: BusyChats.OUTPUT_PARTS,
      items: Array.from({ length: BusyChats.STEPS }, (__, step) => BusyChats.itemOf(`${t} ${round}-${step}`))
    })));
  }

  private static itemOf(name: string): unknown {
    const command = `grep -rn "${name}" src`;
    const line = `src/${name.replaceAll(" ", "-")}.ts: found\n`;
    return {
      type: "commandExecution",
      id: name.replaceAll(" ", "-"),
      command,
      cwd: import.meta.dirname,
      status: "completed",
      commandActions: [{ type: "unknown", command }],
      aggregatedOutput: line.repeat(Math.ceil(BusyChats.OUTPUT_LENGTH / line.length)),
      exitCode: 0
    };
  }

  private static askedOf(title: string, round: number): string {
    return `${title}, look for part ${round + 1}`;
  }

  private static answerOf(title: string, round: number): string {
    return `${title}: part ${round + 1} is found.`;
  }

  private panelOf(title: string): Locator {
    return this.page.getByRole("tabpanel", { name: title, exact: true });
  }

  private async showAsync(title: string): Promise<void> {
    await this.page.getByRole("treeitem", { name: title }).first().dblclick({ timeout: 60_000 });
    await expect(this.panelOf(title).getByRole("combobox", { name: "Message", exact: true })).toBeEditable({ timeout: 60_000 });
  }

  private async askAsync(title: string): Promise<void> {
    await this.showAsync(title);
    await this.panelOf(title).getByRole("combobox", { name: "Message", exact: true }).fill(BusyChats.askedOf(title, this.round));
    await this.panelOf(title).getByRole("button", { name: "Send", exact: true }).click({ timeout: 60_000 });
  }

  private async expectAnswerAsync(title: string): Promise<void> {
    await this.showAsync(title);
    await expect(this.panelOf(title).getByText(BusyChats.answerOf(title, this.round), { exact: true })).toBeVisible({ timeout: 60_000 });
    await expect(this.panelOf(title).getByRole("button", { name: "Send", exact: true })).toBeVisible({ timeout: 60_000 });
  }
}
