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

import { test } from "./fixtures/teamrun-app.fixture.ts";
import type { MessagePageReads } from "./types/message-page-reads.ts";

const MESSAGES = 600;
const BLOCK = 50;
const BLOCKS: readonly number[] = [6, 1, 9, 3, 7, 2];
const REQUEST_CHANNEL = "desktop:request";
const PAGE_METHOD = "teamrun.messagePage";

function emptyShareOf(view: Element): number {
  const box = view.getBoundingClientRect();
  const slots = [...view.querySelectorAll(".nol-virtual-list-slot")].filter(t => {
    const { top, bottom } = t.getBoundingClientRect();
    return bottom > box.top && top < box.bottom;
  });
  if (slots.length === 0)
    return 1;
  const empty = slots.filter(t => !t.querySelector(".nol-virtual-list-row > *")).map(t => t.getBoundingClientRect());
  return empty.reduce((sum, t) => sum + Math.min(t.bottom, box.bottom) - Math.max(t.top, box.top), 0) / box.height;
}

class Load {
  public readonly name: string;
  public readonly steps: number;
  public readonly stepLength: number;

  public constructor(name: string, steps: number, stepLength: number) {
    this.name = name;
    this.steps = steps;
    this.stepLength = stepLength;
  }
}

const LOADS: readonly Load[] = [new Load("19 MB a page", 50, 15_000), new Load("4 MB a page of small steps", 160, 1_000)];

for (const load of LOADS)
  test(`reads each block of a far jump in one request with short step strings, through a chat of ${load.name}`, async ({ app }) => {
    test.setTimeout(600_000);
    await app.openChatAsync();
    await app.sendAsync("Hello");
    const module = path.join(app.dataFolder, "modules", "teamrun", "teamrun.sqlite");
    const readRows = (): Record<string, unknown>[] => {
      const database = new DatabaseSync(module, { timeout: 5_000 });
      try {
        return database.prepare("SELECT id, chatId, sequence, status, json, createdAt, updatedAt FROM messages ORDER BY sequence").all();
      }
      finally {
        database.close();
      }
    };
    await expect.poll(() => readRows().filter(t => t["status"] === "Completed").length, { timeout: 120_000 }).toBe(2);
    expect(app.quit()).toContain("\"outcome\":\"Quit\"");
    await app.waitForExitAsync();

    const [asked, answered] = readRows();
    const line = "a line of made-up output, number 0123456789\n";
    const database = new DatabaseSync(module, { timeout: 5_000 });
    const insert = database.prepare("INSERT INTO messages (id, chatId, sequence, status, json, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)");
    database.exec("BEGIN");
    for (let sequence = 2; sequence < MESSAGES; sequence++) {
      const isReply = sequence % 2 === 1;
      const from = isReply ? answered : asked;
      const message = JSON.parse(String(from?.["json"])) as Record<string, unknown>;
      const at = new Date(Date.parse("2026-01-01T00:00:00.000Z") + sequence * 60_000).toISOString();
      message["id"] = `jump-${String(sequence)}`;
      message["sequence"] = sequence;
      message["createdAt"] = at;
      if (message["startedAt"])
        message["startedAt"] = at;
      if (message["endedAt"])
        message["endedAt"] = at;
      if (isReply) {
        message["inReplyTo"] = `jump-${String(sequence - 1)}`;
        const steps = Array.from({ length: load.steps }, (_, index) => ({ sequence: index, kind: "Command", text: `npm run step-${String(index)}`,
          payload: { command: `npm run step-${String(index)}`, output: line.repeat(Math.ceil(load.stepLength / line.length)), exitCode: 0 }, createdAt: at }));
        message["details"] = [...steps, { sequence: load.steps, kind: "Text", text: `Answer ${String(sequence)}.`, payload: null, createdAt: at }];
      }
      else
        message["details"] = [{ sequence: 0, kind: "Text", text: `Question ${String(sequence)}?`, payload: null, createdAt: at }];
      insert.run(message["id"], String(from?.["chatId"]), sequence, "Completed", JSON.stringify(message), at, at);
    }
    database.exec("COMMIT");
    database.close();

    const page = await app.startAsync();
    const list = page.locator("nol-teamrun-history .nol-virtual-list-viewport").first();
    const row = page.locator(".nol-teamrun-conversation-row").first();
    await expect(row).toBeVisible({ timeout: 120_000 });
    if (!await list.isVisible())
      await row.click();
    await expect(list.getByText(`Answer ${String(MESSAGES - 1)}.`)).toBeVisible({ timeout: 120_000 });

    await app.electronApp.evaluate(({ ipcMain }, names) => {
      const handlers: ReadonlyMap<string, (...values: unknown[]) => Promise<unknown>> = Reflect.get(ipcMain, "_invokeHandlers");
      const answer = handlers.get(names.channel);
      if (Object.isUndefined(answer))
        throw new Error(`Nothing answers ${names.channel}.`);
      const reads: MessagePageReads = [];
      globalThis.messagePageReads = reads;
      const longestOf = (value: unknown): number => Object.isString(value) ? value.length
        : Object.values(Object.isObject(value) || Array.isArray(value) ? value : {}).reduce((most: number, t: unknown) => Math.max(most, longestOf(t)), 0);
      ipcMain.removeHandler(names.channel);
      ipcMain.handle(names.channel, async (event, method: unknown, payload: unknown, ...rest: unknown[]) => {
        const answered = await answer(event, method, payload, ...rest);
        if (method === names.method && Object.isObject(payload))
          reads.push({ limit: Reflect.get(payload, "limit"), longest: longestOf(answered) });
        return answered;
      });
    }, { channel: REQUEST_CHANNEL, method: PAGE_METHOD });
    const readsAsync = (): Promise<MessagePageReads> => app.electronApp.evaluate(() => globalThis.messagePageReads ?? []);

    for (const block of BLOCKS) {
      await list.evaluate((view, place) => {
        view.dispatchEvent(new WheelEvent("wheel", { deltaY: -1 }));
        view.scrollTop = Math.round((view.scrollHeight - view.clientHeight) * place);
      }, (block * BLOCK + BLOCK / 2) / MESSAGES);
      await expect.poll(() => list.evaluate(emptyShareOf), { timeout: 120_000 }).toBeLessThanOrEqual(0.02);
    }
    const reads = await readsAsync();

    expect(reads.length).toBeGreaterThanOrEqual(BLOCKS.length);
    expect(reads.filter(t => t.limit !== BLOCK)).toEqual([]);
    expect(reads.filter(t => t.longest >= load.stepLength)).toEqual([]);
    expect(app.unexpectedFailures).toEqual([]);
  });
