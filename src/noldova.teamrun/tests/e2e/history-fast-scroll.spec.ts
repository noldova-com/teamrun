/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DatabaseSync } from "node:sqlite";
import { appendFileSync } from "node:fs";
import path from "node:path";

import "@noldova/context.core";
import { expect } from "playwright/test";

import { test } from "./fixtures/teamrun-app.fixture.ts";

const MESSAGES = 3_000;
const LINE = "a line of made-up output, number 0123456789\n";
const STEPS: readonly number[] = [1_200, ...Array.from({ length: Number(process.env["PASSES"] ?? "10") }, () => 3_000)];
const MOST_STEPS = 2_000;
const MOST_EMPTY_SHARE = 0.1;
const MOST_IN_A_ROW = 12;
const MOST_MISSING_SHARE = 0.02;
const PARTS = 10;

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

class EmptySteps {
  public readonly count: number;
  public readonly longest: number;

  public constructor(missing: readonly number[]) {
    let count = 0;
    let longest = 0;
    let blank = 0;
    for (const share of missing) {
      blank = share > MOST_MISSING_SHARE ? blank + 1 : 0;
      count += blank > 0 ? 1 : 0;
      longest = Math.max(longest, blank);
    }
    this.count = count;
    this.longest = longest;
  }
}

const LOADS: readonly Load[] = [new Load("4 MB a page", 20, 8_000)];

test("counts the empty steps in a row from the first step of a pass on", () => {
  const drawn = (count: number): readonly number[] => Array.from({ length: count }, () => 0);
  const blank = (count: number): readonly number[] => Array.from({ length: count }, () => 1);
  const passes = [[...blank(12), ...drawn(134)], [...blank(13), ...drawn(133)], [...drawn(60), ...blank(12), ...drawn(74)],
    [...drawn(60), ...blank(13), ...drawn(73)]];

  expect(passes.map(t => new EmptySteps(t)).map(t => [t.count, t.longest])).toEqual([[12, 12], [13, 13], [12, 12], [13, 13]]);
});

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
          const steps = Array.from({ length: load.steps }, (_, index) => ({ sequence: index, kind: "Command", text: `npm run step-${String(index)}`,
            createdAt: at,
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
      const scroll = await list.evaluate(async (view, [size, mostSteps, parts]) => {
        const frame = (): Promise<number> => new Promise(resolve => requestAnimationFrame(resolve));
        const painted = (): Promise<void> => new Promise(resolve => {
          const channel = new MessageChannel();
          channel.port1.onmessage = () => resolve();
          channel.port2.postMessage(0);
        });
        const look = (): [number, number, number, number, number] => {
          const box = view.getBoundingClientRect();
          const rows = Number(view.querySelector(".nol-virtual-list-row[aria-setsize]")?.getAttribute("aria-setsize"));
          const slots = Array.from(view.querySelectorAll<HTMLElement>(".nol-virtual-list-slot"))
            .map(slot => ({ rect: slot.getBoundingClientRect(), index: Number(slot.dataset["nolRow"]),
              drawn: slot.querySelector(".nol-virtual-list-row > *") !== null }))
            .filter(t => t.rect.height > 0 && t.rect.bottom > box.top && t.rect.top < box.bottom)
            .sort((a, b) => a.rect.top - b.rect.top);
          let missing = 0;
          let cursor = box.top;
          for (const { rect, index, drawn } of slots) {
            const top = Math.max(rect.top, box.top);
            const bottom = Math.min(rect.bottom, box.bottom);
            if (top > cursor && !(cursor === box.top && index === 0))
              missing += top - cursor;
            if (!drawn)
              missing += bottom - top;
            cursor = Math.max(cursor, bottom);
          }
          const last = slots.at(-1);
          if (cursor < box.bottom && last?.index !== rows - 1)
            missing += box.bottom - cursor;
          const at = slots.find(t => t.rect.top <= box.top) ?? slots.at(0);
          return [missing / box.height, at ? at.index : Number.NaN, at ? box.top - at.rect.top : Number.NaN,
            at?.drawn === true ? at.index : Number.NaN, last?.drawn === true ? last.index : Number.NaN];
        };
        view.dispatchEvent(new WheelEvent("wheel", { deltaY: 1 }));
        view.scrollTop = view.scrollHeight;
        for (let count = 0; count < 120; count++)
          await frame();
        const rowCount = Number(view.querySelector(".nol-virtual-list-row[aria-setsize]")?.getAttribute("aria-setsize"));
        let [, row, into, , start] = look();
        for (let count = 0; count < mostSteps && start !== rowCount - 1; count++) {
          view.scrollTop = view.scrollHeight;
          await frame();
          [, row, into, , start] = look();
        }
        const missing: number[] = [];
        const times: number[] = [];
        const places: number[] = [];
        const begun = performance.timeOrigin + performance.now();
        const reached = new Set<number>();
        let current = row;
        let stalls = 0;
        while (missing.length < mostSteps && !(view.scrollTop === 0 && current === 0)) {
          await painted();
          await frame();
          view.dispatchEvent(new WheelEvent("wheel", { deltaY: -size }));
          view.scrollTop -= size;
          await painted();
          const [share, nextRow, nextInto, drawnRow] = look();
          missing.push(share);
          times.push(performance.timeOrigin + performance.now());
          places.push(nextRow);
          current = nextRow;
          if (!Number.isNaN(drawnRow))
            reached.add(Math.floor(drawnRow * parts / rowCount));
          if (nextRow < row || (nextRow === row && nextInto < into))
            [row, into] = [nextRow, nextInto];
          else
            stalls++;
        }
        for (let count = 0; count < 10; count++)
          await frame();
        const [, , , end] = look();
        const logs = globalThis as unknown as { readLog?: { asked: number }[]; askLog?: { asked: number }[] };
        const queue = (logs.readLog ?? []).filter(t => t.asked >= begun - 2_000);
        const asks = (logs.askLog ?? []).filter(t => t.asked >= begun - 2_000);
        return { begun, times, places, queue, asks, missing, stalls, start, end, top: view.scrollTop, reached: reached.size };
      }, [step, MOST_STEPS, PARTS] as const);

      const empty = new EmptySteps(scroll.missing);
      const steps = scroll.missing.length;
      appendFileSync("/home/runner/work/teamrun/teamrun/_build/flake-proof/passes.jsonl".toString(), JSON.stringify({ step, count: empty.count, longest: empty.longest, ...scroll }) + "\n");
      console.log(`PASS ${String(step)} ${String(empty.count)} of ${String(steps)}, ${String(empty.longest)} in a row`);
      const counts = `steps of ${String(step)} px: ${String(empty.count)} of ${String(steps)} met empty space, ${String(empty.longest)} in a row, `
        + `${String(scroll.stalls)} didn't move up, and the pass went from row ${String(scroll.start)} to row ${String(scroll.end)}`;
      expect([scroll.start, scroll.end, scroll.top], counts).toEqual([MESSAGES - 1, 0, 0]);
      expect(scroll.reached, `${counts}, through ${String(scroll.reached)} of ${String(PARTS)} parts of the chat`).toBe(PARTS);
    }

    expect(app.unexpectedFailures).toEqual([]);
  });
