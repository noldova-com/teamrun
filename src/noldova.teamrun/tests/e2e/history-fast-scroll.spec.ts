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

const MESSAGES = 600;
const LINE = "a line of made-up output, number 0123456789\n";
const STEPS: readonly number[] = [1_200, 3_000];
const MOST_EMPTY_SHARE = 0.1;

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

const LOADS: readonly Load[] = [new Load("no steps", 0, 0), new Load("4 MB a page", 20, 8_000)];

for (const load of LOADS)
  test(`draws the rows a fast scroll reaches before it paints them, in a chat of ${load.name}`, async ({ app }) => {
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
    const database = new DatabaseSync(module, { timeout: 5_000 });
    try {
      const insert = database.prepare("INSERT INTO messages (id, chatId, sequence, status, json, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)");
      database.exec("BEGIN");
      for (let sequence = 2; sequence < MESSAGES; sequence++) {
        const isReply = sequence % 2 === 1;
        const from = isReply ? answered : asked;
        const message = JSON.parse(String(from?.["json"])) as Record<string, unknown>;
        const at = new Date(Date.parse("2026-01-01T00:00:00.000Z") + sequence * 60_000).toISOString();
        const id = `scroll-${String(sequence)}`;
        message["id"] = id;
        message["sequence"] = sequence;
        message["createdAt"] = at;
        if (message["startedAt"])
          message["startedAt"] = at;
        if (message["endedAt"])
          message["endedAt"] = at;
        if (isReply) {
          message["inReplyTo"] = `scroll-${String(sequence - 1)}`;
          const steps = Array.from({ length: load.steps }, (_, index) => ({ sequence: index, kind: "Command", text: `npm run step-${String(index)}`, createdAt: at,
            payload: { command: `npm run step-${String(index)}`, output: LINE.repeat(Math.ceil(load.stepLength / LINE.length)), exitCode: 0 } }));
          message["details"] = [...steps, { sequence: load.steps, kind: "Text", createdAt: at, payload: null,
            text: `Answer ${String(sequence)}. ${"This is a sentence of an answer that a teammate wrote. ".repeat(3 + sequence % 11)}` }];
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

    for (const step of STEPS) {
      const scroll = await list.evaluate(async (view, size) => {
        const frame = (): Promise<number> => new Promise(resolve => requestAnimationFrame(resolve));
        const isEmpty = (): boolean => {
          const box = view.getBoundingClientRect();
          let covered = 0;
          let blank = 0;
          for (const slot of view.querySelectorAll(".nol-virtual-list-slot")) {
            const rect = slot.getBoundingClientRect();
            const height = Math.min(rect.bottom, box.bottom) - Math.max(rect.top, box.top);
            if (height <= 0)
              continue;
            covered += height;
            if (!slot.querySelector(".nol-virtual-list-row > *"))
              blank += height;
          }
          return box.height - covered - 40 > box.height * 0.02 || blank > box.height * 0.02;
        };
        view.dispatchEvent(new WheelEvent("wheel", { deltaY: 1 }));
        view.scrollTop = view.scrollHeight;
        for (let count = 0; count < 120; count++)
          await frame();
        const painted = (): Promise<void> => new Promise(resolve => {
          const channel = new MessageChannel();
          channel.port1.onmessage = () => resolve();
          channel.port2.postMessage(0);
        });
        let steps = 0;
        let empty = 0;
        await frame();
        while (view.scrollTop > 0 && steps < 300) {
          view.dispatchEvent(new WheelEvent("wheel", { deltaY: -size }));
          view.scrollTop -= size;
          await painted();
          if (steps > 0 && isEmpty())
            empty++;
          steps++;
          await frame();
        }
        return { steps, empty };
      }, step);

      expect(scroll.steps, `steps of ${String(step)} px`).toBeGreaterThan(10);
      expect(scroll.empty, `${String(scroll.empty)} of ${String(scroll.steps)} steps of ${String(step)} px met empty space`)
        .toBeLessThanOrEqual(Math.floor(scroll.steps * MOST_EMPTY_SHARE));
    }

    expect(app.unexpectedFailures).toEqual([]);
  });
