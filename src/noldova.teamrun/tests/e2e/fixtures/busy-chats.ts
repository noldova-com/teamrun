/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFileSync } from "node:fs";
import path from "node:path";

import { type Locator, type Page, expect } from "playwright/test";

import { CodexDouble } from "./codex-double.ts";
import { HeapTexts } from "./heap-texts.ts";
import { RunningCommand } from "./running-command.ts";
import { TeamRunApp } from "./teamrun-app.fixture.ts";

export class BusyChats {
  private static readonly OUTPUT_LENGTH: number = 16_000;
  private static readonly OUTPUT_PARTS: number = 4;
  private static readonly ROUNDS: number = 5;
  private static readonly SCENE: string = "busy-chats.json";
  private static readonly STEPS: number = 40;
  private static readonly STEP_NAME: RegExp = /Busy-[a-z]+-\d+-\d+(?=\.ts)/u;
  private static readonly TITLES: readonly string[] = ["Busy one", "Busy two", "Busy three"];

  private readonly page: Page;
  private round: number = 0;

  private constructor(page: Page) {
    this.page = page;
  }

  public static async openAsync(app: TeamRunApp): Promise<BusyChats> {
    const scene = path.join(app.work, BusyChats.SCENE);
    writeFileSync(scene, JSON.stringify({ turns: BusyChats.turnsOf() }));
    const page = await app.openChatAsync({ [CodexDouble.SCENE_VARIABLE]: scene });
    BusyChats.TITLES.forEach(t => app.run(["teamrun", "new-chat", "--title", t, "--json"]));
    return new BusyChats(page);
  }

  public get steps(): readonly string[] {
    return BusyChats.TITLES.flatMap(t => Array.from({ length: BusyChats.ROUNDS }, (_, round) =>
      Array.from({ length: BusyChats.STEPS }, (__, step) => BusyChats.stepOf(t, round, step))).flat()).toSorted();
  }

  public get titles(): readonly string[] {
    return BusyChats.TITLES;
  }

  public repliesHeldTwice(title: string, texts: HeapTexts): readonly number[] {
    return Array.from({ length: BusyChats.ROUNDS }, (_, round) => round)
      .filter(t => Array.from({ length: BusyChats.STEPS }, (_, step) => BusyChats.stepOf(title, t, step)).some(name => texts.copiesOf(name).length > 1));
  }

  public async replyAsync(): Promise<void> {
    while (this.round < BusyChats.ROUNDS) {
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

  public readTextsAsync(): Promise<HeapTexts> {
    return HeapTexts.readAsync(this.page, BusyChats.STEP_NAME);
  }

  private static turnsOf(): readonly unknown[] {
    return BusyChats.TITLES.flatMap(t => Array.from({ length: BusyChats.ROUNDS }, (_, round) => ({
      asked: BusyChats.askedOf(t, round),
      answer: BusyChats.answerOf(t, round),
      outputParts: BusyChats.OUTPUT_PARTS,
      items: Array.from({ length: BusyChats.STEPS }, (__, step) => BusyChats.itemOf(BusyChats.stepOf(t, round, step)))
    })));
  }

  private static stepOf(title: string, round: number, step: number): string {
    return `${title.replaceAll(" ", "-")}-${round}-${step}`;
  }

  private static itemOf(name: string): unknown {
    const command = `grep -rn "${name}" src`;
    const line = `src/${name}.ts: found\n`;
    return {
      type: "commandExecution",
      id: name,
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
