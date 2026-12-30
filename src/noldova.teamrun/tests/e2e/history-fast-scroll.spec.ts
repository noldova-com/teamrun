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
import type { IFastPass } from "./interfaces/i-fast-pass.ts";
import type { IListView } from "./interfaces/i-list-view.ts";
import type { IScrollPasses } from "./interfaces/i-scroll-passes.ts";
import type { ISlowPass } from "./interfaces/i-slow-pass.ts";

const MESSAGES = 3_000;
const SLOW_ROWS = 1_200;
const LINE = "a line of made-up output, number 0123456789\n";
const MOST_STEPS = 5_000;
const FAST_STEP = 3_000;
const OVERLAP = 60;
const PARTS = 10;
const SEAM = 1;
const REST_FRAMES = 3;
const MOST_FRAMES = 1_800;
const KEPT_WRITES = 20;
const NAMED_LOSSES = 3;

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
  test(`scrolls fast through rows it hasn't read, and slowly without a missed row or a jump, with no empty space at rest, in a chat of ${load.name}`, async ({ app }) => {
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

    const scroll = await list.evaluate(async (view, limits): Promise<IScrollPasses> => {
      const [mostSteps, fastStep, slowRows, overlap, parts, seam, restFrames, mostFrames, keptWrites, namedLosses] = limits;
      const frame = (): Promise<number> => new Promise(resolve => requestAnimationFrame(resolve));
      const painted = (): Promise<void> => new Promise(resolve => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => resolve();
        channel.port2.postMessage(0);
      });
      const look = (): IListView => {
        const box = view.getBoundingClientRect();
        const slots = Array.from(view.querySelectorAll<HTMLElement>(".nol-virtual-list-slot"))
          .map(slot => ({ rect: slot.getBoundingClientRect(), index: Number(slot.dataset["nolRow"]),
            drawn: slot.querySelector(".nol-virtual-list-row > *") !== null }))
          .filter(t => t.rect.height > 0 && t.rect.bottom > box.top && t.rect.top < box.bottom)
          .sort((a, b) => a.rect.top - b.rect.top);
        let empty = 0;
        let cursor = box.top;
        for (const { rect, index, drawn } of slots) {
          const top = Math.max(rect.top, box.top);
          const bottom = Math.min(rect.bottom, box.bottom);
          if (top > cursor && !(cursor === box.top && index === 0))
            empty += top - cursor;
          if (!drawn)
            empty += bottom - top;
          cursor = Math.max(cursor, bottom);
        }
        const last = slots.at(-1);
        if (cursor < box.bottom && last?.index !== rowCount - 1)
          empty += box.bottom - cursor;
        return { empty, tops: new Map(slots.map(t => [t.index, t.rect.top - box.top])), first: slots.at(0)?.index ?? Number.NaN,
          last: last?.index ?? Number.NaN, drawn: slots.filter(t => t.drawn).map(t => t.index) };
      };
      const placeOf = ({ tops }: IListView): string => JSON.stringify([...tops, view.scrollTop, view.scrollHeight]);
      const rest = async (): Promise<IListView> => {
        await painted();
        let seen = look();
        for (let count = 0, still = 0; count < mostFrames && (seen.empty > seam || still < restFrames); count++) {
          await frame();
          await painted();
          const next = look();
          still = placeOf(next) === placeOf(seen) ? still + 1 : 0;
          seen = next;
        }
        return seen;
      };
      const writes: string[] = [];
      let writer = "list";
      const place = Object.getOwnPropertyDescriptor(Element.prototype, "scrollTop");
      const readTop = (): number => Number(place?.get?.call(view));
      const note = (what: string): void => {
        writes.push(`${what} ${readTop().toFixed(0)} at ${performance.now().toFixed(1)}`);
        if (writes.length > keptWrites)
          writes.shift();
      };
      Object.defineProperty(view, "scrollTop", { configurable: true, get: readTop, set: (top: number) => {
        const from = readTop();
        place?.set?.call(view, top);
        note(`${writer} from ${from.toFixed(0)} to`);
      } });
      view.addEventListener("scroll", () => note("told"), { capture: true });
      const write = (name: string, top: number): void => {
        writer = name;
        view.scrollTop = top;
        writer = "list";
      };
      const step = async (size: number, settled: boolean = false): Promise<number> => {
        if (!settled) {
          await painted();
          await frame();
        }
        const from = view.scrollTop;
        view.dispatchEvent(new WheelEvent("wheel", { deltaY: -size }));
        write("test's step", from - size);
        return from;
      };
      const end = async (): Promise<IListView> => {
        view.dispatchEvent(new WheelEvent("wheel", { deltaY: 1 }));
        write("test's jump", view.scrollHeight);
        await frame();
        let seen = await rest();
        for (let count = 0; count < mostSteps && seen.last !== rowCount - 1 && seen.empty <= seam; count++) {
          write("test's jump", view.scrollHeight);
          await frame();
          seen = await rest();
        }
        return seen;
      };
      const rowCount = Number(view.querySelector(".nol-virtual-list-row[aria-setsize]")?.getAttribute("aria-setsize"));

      let seen = await end();
      const fast: IFastPass = { start: seen.last, end: Number.NaN, top: Number.NaN, steps: 0, back: 0, lost: 0,
        halfEmpty: Number.NaN, endEmpty: seen.empty, parts: 0, writes: [] };
      const reached = new Set<number>();
      let row = seen.first;
      let aim = Number.NaN;
      let moved = Number.NaN;
      while (fast.steps < mostSteps && seen.empty <= seam && !(view.scrollTop === 0 && row === 0)) {
        const from = await step(fastStep);
        if (from - aim > moved / 2) {
          fast.lost++;
          if (fast.lost <= namedLosses)
            fast.writes.push(...writes, `aimed at ${aim.toFixed(0)}, found at ${from.toFixed(0)}`);
        }
        moved = Math.min(fastStep, from);
        aim = from - moved;
        await painted();
        const { first } = look();
        fast.steps++;
        if (Number.isNaN(first))
          continue;
        reached.add(Math.floor(first * parts / rowCount));
        fast.back = Math.max(fast.back, first - row);
        row = first;
        if (Number.isNaN(fast.halfEmpty) && row < rowCount / 2) {
          seen = await rest();
          fast.halfEmpty = seen.empty;
          row = seen.first;
        }
      }
      seen = await rest();
      fast.end = seen.first;
      fast.endEmpty = Math.max(fast.endEmpty, seen.empty);
      fast.top = view.scrollTop;
      fast.parts = reached.size;

      seen = await end();
      const slow: ISlowPass = { start: seen.last, end: Number.NaN, steps: 0, unfilled: seen.empty > seam ? seen.first : -1, jumps: [], missed: [] };
      const drawn = new Set(seen.drawn);
      const lowest = rowCount - slowRows;
      const size = view.clientHeight - overlap;
      while (slow.steps < mostSteps && slow.unfilled < 0 && seen.first > lowest) {
        const before = seen;
        await step(size, slow.steps > 0);
        seen = await rest();
        slow.steps++;
        if (seen.empty > seam)
          slow.unfilled = seen.first;
        seen.drawn.forEach(t => drawn.add(t));
        const moves = [...seen.tops].filter(([index]) => before.tops.has(index)).map(([index, top]) => top - (before.tops.get(index) ?? Number.NaN));
        if (moves.length === 0 || moves.some(t => Math.abs(t - size) > seam))
          slow.jumps.push(`step ${String(slow.steps)} of ${String(size)} px to row ${String(seen.first)} moved ${moves.map(t => t.toFixed(1)).join(", ")}`);
      }
      slow.end = seen.first;
      slow.missed = Array.from({ length: slowRows }, (_, index) => lowest + index).filter(t => !drawn.has(t));
      return { rowCount, fast, slow };
    }, [MOST_STEPS, FAST_STEP, SLOW_ROWS, OVERLAP, PARTS, SEAM, REST_FRAMES, MOST_FRAMES, KEPT_WRITES, NAMED_LOSSES] as const);

    const said = JSON.stringify({ ...scroll, slow: { ...scroll.slow, jumps: scroll.slow.jumps.slice(0, 5), missed: scroll.slow.missed.slice(0, 5) } });
    expect(scroll.rowCount, said).toBe(MESSAGES);
    expect([scroll.fast.start, scroll.fast.end, scroll.fast.top, scroll.fast.parts], said).toEqual([MESSAGES - 1, 0, 0, PARTS]);
    expect(scroll.fast.back, said).toBeLessThanOrEqual(0);
    expect(scroll.fast.lost, said).toBe(0);
    expect(Math.max(scroll.fast.halfEmpty, scroll.fast.endEmpty), said).toBeLessThanOrEqual(SEAM);
    expect(scroll.slow.start, said).toBe(MESSAGES - 1);
    expect(scroll.slow.unfilled, said).toBe(-1);
    expect(scroll.slow.end, said).toBeLessThanOrEqual(MESSAGES - SLOW_ROWS);
    expect(scroll.slow.missed.length, said).toBe(0);
    expect(scroll.slow.jumps.length, said).toBe(0);

    expect(app.unexpectedFailures).toEqual([]);
  });
