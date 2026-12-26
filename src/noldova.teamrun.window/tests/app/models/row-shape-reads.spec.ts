/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { MessagePage, MessageShape, MessageShapes } from "@noldova/teamrun.protocol";

import { ConversationHistorySource } from "../../../src/app/models/conversation-history-source";
import { RowShapeReads } from "../../../src/app/models/row-shape-reads";

describe("RowShapeReads", () => {
  let source: ConversationHistorySource;
  let asked: number[];

  beforeEach(() => {
    source = new ConversationHistorySource(new MessagePage([], true, false, 450), () => Promise.resolve([]));
    asked = [];
    vi.stubGlobal("requestIdleCallback", (callback: IdleRequestCallback): number => window.setTimeout(() => callback({ didTimeout: false, timeRemaining: () => 50 })));
  });

  afterEach(() => vi.unstubAllGlobals());

  const shapesBefore = (before: number, limit: number): MessageShapes => {
    asked.push(before);
    return new MessageShapes(before - limit, Array.from({ length: limit }, () => new MessageShape("t", 5, null)));
  };

  it("reads the whole chat from its end, one block after the other", async () => {
    await new RowShapeReads(source, (before, limit) => Promise.resolve(shapesBefore(before, limit))).readAllAsync();

    expect(asked).toEqual([500, 400, 300, 200, 100]);
    expect(source.shapes.newestUnread(source.length())).toBeNull();
  });

  it("reads the block of an asked row at once, and after it only the last one asked for meanwhile", async () => {
    const answers: (() => void)[] = [];
    const reads = new RowShapeReads(source, (before, limit) => new Promise(resolve => {
      const shapes = shapesBefore(before, limit);
      answers.push(() => resolve(shapes));
    }));
    const asking = reads.askAsync(10);
    await Promise.all([reads.askAsync(210), reads.askAsync(120)]);
    answers[0]?.();
    await vi.waitUntil(() => answers.length === 2);
    answers[1]?.();
    await asking;
    await reads.askAsync(150);

    expect(asked).toEqual([100, 200]);
  });

  it("reads nothing more after a failed read", async () => {
    const reads = new RowShapeReads(source, before => {
      asked.push(before);
      return Promise.reject(new Error("The module has stopped."));
    });
    await reads.askAsync(10);
    await reads.askAsync(120);
    await reads.readAllAsync();

    expect(asked).toEqual([100]);
    expect(source.shapeAt(10)).toBeNull();
  });

  it("keeps nothing of a read that ends after the chat was left", async () => {
    let answer: () => void = () => undefined;
    const reads = new RowShapeReads(source, (before, limit) => new Promise(resolve => {
      const shapes = shapesBefore(before, limit);
      answer = () => resolve(shapes);
    }));
    const asking = reads.askAsync(10);
    reads.end();
    answer();
    await asking;
    await reads.readAllAsync();

    expect(asked).toEqual([100]);
    expect(source.shapeAt(10)).toBeNull();
  });
});
