/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DatabaseSync } from "node:sqlite";
import path from "node:path";

import "@noldova/context.core";
import { expect } from "playwright/test";

import { SavedWork } from "./fixtures/saved-work.ts";
import { TeamRunApp, test as base } from "./fixtures/teamrun-app.fixture.ts";
import type { ISavedChatFixtures } from "./interfaces/i-saved-chat-fixtures.ts";

const MESSAGES = 600;
const BLOCK = 50;
const FILES = "nol-teamrun-edited-files";
const READING_REST = "Reading this reply's earlier steps";
const BLOCKS: readonly number[] = [6, 1, 9, 3, 7, 2];

const LINE = "a line of made-up output, number 0123456789\n";

class Load {
  public readonly name: string;
  public readonly steps: number;
  public readonly lines: number;
  public readonly kind: string;

  public constructor(name: string, steps: number, lines: number, kind: string = "Command") {
    this.kind = kind;
    this.name = name;
    this.steps = steps;
    this.lines = lines;
  }

  public get addedLines(): number | null {
    return this.kind === "Command" ? null : this.steps * this.lines;
  }

  public detailsAt(index: number, at: string): Record<string, unknown>[] {
    const text = LINE.repeat(this.lines);
    const file = `file-${String(index)}.txt`;
    switch (this.kind) {
      case "FileChange":
        return [{ sequence: index, kind: "FileChange", text: file, createdAt: at, payload: { changes: [{ path: file, kind: "add", diff: text }] } }];
      case "Patch":
        return [{ sequence: 2 * index, kind: "Command", text: `Write: ${file}`, createdAt: at,
          payload: { tool: "Write", toolUseId: `write-${String(index)}`, input: { file_path: file, content: text } } },
        { sequence: 2 * index + 1, kind: "Note", text: `Wrote ${file}`, createdAt: at,
          payload: { toolUseId: `write-${String(index)}`, isError: false, patch: `@@ -0,0 +1,${String(this.lines)} @@\n${`+${LINE}`.repeat(this.lines)}` } }];
      default:
        return [{ sequence: index, kind: "Command", text: `npm run step-${String(index)}`, createdAt: at,
          payload: { command: `npm run step-${String(index)}`, output: text, exitCode: 0 } }];
    }
  }
}

const LOADS: readonly Load[] = [new Load("19 MB a page", 50, 341), new Load("4 MB a page of small steps", 160, 23),
  new Load("8 MB a page of file changes", 40, 182, "FileChange"), new Load("8 MB a page of edits with their patches", 20, 182, "Patch")];

class ChatRows {
  private readonly file: string;

  public constructor(app: TeamRunApp) {
    this.file = path.join(app.dataFolder, "modules", "teamrun", "teamrun.sqlite");
  }

  public open(): DatabaseSync {
    return new DatabaseSync(this.file, { timeout: 5_000 });
  }

  public read(): Record<string, unknown>[] {
    const database = this.open();
    try {
      return database.prepare("SELECT id, chatId, sequence, status, json, createdAt, updatedAt FROM messages ORDER BY sequence").all();
    }
    finally {
      database.close();
    }
  }
}

const test = base.extend<object, ISavedChatFixtures>({
  savedChat: [async ({}, use) => {
    const saved = new SavedWork();
    try {
      await new TeamRunApp().runAsync(base.info(), async app => {
        const rows = new ChatRows(app);
        await app.openChatAsync();
        await app.sendAsync("Hello");
        await expect.poll(() => rows.read().filter(t => t["status"] === "Completed").length, { timeout: 120_000 }).toBe(2);
        expect(app.quit()).toContain("\"outcome\":\"Quit\"");
        expect(await app.waitForExitAsync()).toBe(0);
        expect(app.unexpectedFailures).toEqual([]);
      }, saved);
      await use(saved);
    }
    finally {
      saved.remove();
    }
  }, { scope: "worker", timeout: 300_000 }],
  savedWork: async ({ savedChat }, use) => use(savedChat)
});

for (const load of LOADS)
  test(`shows every row in view, and the whole of its reply, after each far jump through a chat of ${load.name}`, async ({ app }) => {
    test.setTimeout(600_000);
    const rows = new ChatRows(app);
    const [asked, answered] = rows.read();
    const database = rows.open();
    try {
      const insert = database.prepare("INSERT INTO messages (id, chatId, sequence, status, json, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)");
      database.exec("BEGIN");
      for (let sequence = 2; sequence < MESSAGES; sequence++) {
        const isReply = sequence % 2 === 1;
        const from = isReply ? answered : asked;
        const message = JSON.parse(String(from?.["json"])) as Record<string, unknown>;
        const at = new Date(Date.parse("2026-01-01T00:00:00.000Z") + sequence * 60_000).toISOString();
        const id = `jump-${String(sequence)}`;
        message["id"] = id;
        message["sequence"] = sequence;
        message["createdAt"] = at;
        if (message["startedAt"])
          message["startedAt"] = at;
        if (message["endedAt"])
          message["endedAt"] = at;
        if (isReply) {
          message["inReplyTo"] = `jump-${String(sequence - 1)}`;
          const steps = Array.from({ length: load.steps }, (_, index) => load.detailsAt(index, at)).flat();
          message["details"] = [...steps, { sequence: steps.length, kind: "Text", text: `Answer ${String(sequence)}.`, payload: null, createdAt: at }];
        }
        else
          message["details"] = [{ sequence: 0, kind: "Text", text: `Question ${String(sequence)}?`, payload: null, createdAt: at }];
        insert.run(id, String(from?.["chatId"]), sequence, "Completed", JSON.stringify(message), at, at);
      }
      database.exec("COMMIT");
    }
    finally {
      database.close();
    }

    const page = await app.startAsync();
    const list = page.locator("nol-teamrun-history .nol-virtual-list-viewport").first();
    const row = page.locator(".nol-teamrun-conversation-row").first();
    await expect(row).toBeVisible({ timeout: 120_000 });
    if (!await list.isVisible())
      await row.click();
    await expect(list.getByText(`Answer ${String(MESSAGES - 1)}.`)).toBeVisible({ timeout: 120_000 });

    for (const block of BLOCKS) {
      await list.evaluate((view, place) => {
        view.dispatchEvent(new WheelEvent("wheel", { deltaY: -1 }));
        view.scrollTop = Math.round((view.scrollHeight - view.clientHeight) * place);
      }, (block * BLOCK + BLOCK / 2) / MESSAGES);
      await expect.poll(() => list.evaluate(view => {
        const box = view.getBoundingClientRect();
        const slots = [...view.querySelectorAll(".nol-virtual-list-slot")].filter(t => {
          const { top, bottom } = t.getBoundingClientRect();
          return bottom > box.top && top < box.bottom;
        });
        return slots.length > 0 && slots.every(t => t.querySelector(".nol-virtual-list-row > *"));
      }), { timeout: 120_000 }).toBe(true);
      await expect(list.getByText(READING_REST)).toHaveCount(0, { timeout: 120_000 });
      if (load.addedLines !== null)
        expect(new Set(await list.locator(FILES).locator(".header .added").allTextContents())).toEqual(new Set([`+${String(load.addedLines)}`]));
    }

    if (load.addedLines !== null) {
      const answer = await list.evaluate((view, card) => {
        const box = view.getBoundingClientRect();
        const inView = [...view.querySelectorAll(".nol-virtual-list-slot")].find(t => {
          const { top } = t.getBoundingClientRect();
          return top >= box.top && top < box.bottom && t.querySelector(card);
        });
        return String(inView?.textContent?.match(/Answer \d+\./u));
      }, FILES);
      expect(answer).toMatch(/^Answer \d+\.$/u);
      const files = list.locator(".nol-virtual-list-slot").filter({ hasText: answer }).locator(FILES);
      await files.locator("button.header").click();
      await files.locator(".name").first().click();
      await expect(files.locator(".diff > .added-line")).toHaveCount(load.lines, { timeout: 120_000 });
    }

    expect(app.unexpectedFailures).toEqual([]);
  });
