/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Message, MessageAuthor, MessageStatus } from "@noldova/teamrun.protocol";

import { MessageControlState } from "../../../src/app/models/message-control-state";
import { MessageIndex } from "../../../src/app/models/message-index";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("MessageIndex", () => {
  const changed = (): MessageControlState => {
    const controls = new MessageControlState();
    controls.wrappingFor(0).add(1);
    return controls;
  };
  const message = (sequence: number): Message => new Message(`m${sequence}`, "c1", sequence, MessageAuthor.User, null,
    MessageStatus.Completed, [], null, SampleData.timestamp, null, SampleData.timestamp);

  it("preserves geometry and controls while reconciling pages and rewind", () => {
    const index = new MessageIndex();
    expect(index.find("m2")).toBeNull();
    index.rememberPage(SampleData.page([message(2), message(3)], true, true));
    const entry = index.find("m2");
    if (Object.isNull(entry))
      throw new Error("Missing index entry");
    entry.height = 340;
    entry.controls = new MessageControlState();
    entry.controls.wrappingFor(0).add(1);
    expect(entry.controls.hasChanges).toBe(true);
    index.rememberPage(SampleData.page([message(1), message(2)], true, true));
    expect(index.entries.map(t => t.sequence)).toEqual([1, 2, 3]);
    expect(index.find("m2")).toBe(entry);
    index.rememberMessage(message(4));
    index.rememberMessage(message(4));
    expect(index.entries).toHaveLength(4);
    index.removeFrom(3);
    expect(index.entries.map(t => t.sequence)).toEqual([1, 2]);
    expect(index.find("m2")?.height).toBe(340);
    expect(index.find("m2")?.controls?.wrappingFor(0).has(1)).toBe(true);
    index.rememberPage(SampleData.page([], false, false));
    expect(index.entries).toHaveLength(0);
  });

  it("moves the entries it knows with their controls, and adds the messages next to them, but none far from them", () => {
    const index = new MessageIndex();
    index.rememberPage(SampleData.page([message(2), message(3)], true, false));
    const entry = index.find("m3");
    index.keep(message(4), changed());
    index.place([message(9).withSequence(3), message(3).withSequence(4), message(4).withSequence(5)]);
    expect(index.entries.map(t => `${t.sequence}:${t.id}`)).toEqual(["2:m2", "3:m9", "4:m3", "5:m4"]);
    expect(index.find("m3")).toBe(entry);
    expect(index.find("m4")?.controls?.hasChanges).toBe(true);
    index.place([message(20), message(21)]);
    expect(index.entries).toHaveLength(4);
  });

  it("starts a separate range for a distant search and removes stale records in refreshed ranges", () => {
    const index = new MessageIndex();
    index.rememberPage(SampleData.page([message(10), message(11)], true, true));
    index.rememberPage(SampleData.page([message(100), message(101)], true, true));
    expect(index.entries.map(t => t.sequence)).toEqual([100, 101]);
    index.rememberPage(SampleData.page([message(0), message(1)], false, true));
    expect(index.entries.map(t => t.sequence)).toEqual([0, 1]);
    index.rememberPage(SampleData.page([message(1), message(2), message(3)], true, true));
    index.rememberPage(SampleData.page([message(1), message(3)], false, false));
    expect(index.entries.map(t => t.sequence)).toEqual([1, 3]);
  });

  it("joins a block that lands while the rows between it and the range are still read, and starts a new range for a far block or page, or once its reads end", () => {
    const index = new MessageIndex();
    index.rememberPage(SampleData.page([message(100), message(101)], true, false));
    index.beginRead(12, 100);
    index.beginRead(50, 100);
    index.endRead(50, 100);
    index.rememberBlock(SampleData.page([message(10), message(11)], true, true));
    expect(index.entries.map(t => t.sequence)).toEqual([10, 11, 100, 101]);
    index.rememberBlock(SampleData.page([message(50), message(51)], true, true));
    expect(index.entries.map(t => t.sequence)).toEqual([10, 11, 50, 51, 100, 101]);
    index.beginRead(2, 10);
    index.rememberPage(SampleData.page([message(0), message(1)], false, true));
    expect(index.entries.map(t => t.sequence)).toEqual([0, 1]);
    index.endRead(2, 10);
    index.endRead(12, 100);
    index.rememberBlock(SampleData.page([message(5)], true, true));
    expect(index.entries.map(t => t.sequence)).toEqual([5]);
    index.endRead(6, 8);
    index.rememberBlock(SampleData.page([message(8)], true, true));
    expect(index.entries.map(t => t.sequence)).toEqual([8]);
  });

  it("keeps an entry with controls through a far page, finds it while away and hands it back with the page that holds it", () => {
    const index = new MessageIndex();
    index.rememberPage(SampleData.page([message(10), message(11)], true, true));
    const kept = index.find("m10");
    const unchanged = index.find("m11");
    if (Object.isNull(kept) || Object.isNull(unchanged))
      throw new Error("Missing index entry");
    kept.controls = changed();
    unchanged.controls = new MessageControlState();
    index.rememberPage(SampleData.page([message(100), message(101)], true, true));
    expect(index.entries.map(t => t.sequence)).toEqual([100, 101]);
    expect(index.find("m10")).toBe(kept);
    expect(index.find("m11")).toBeNull();
    index.rememberPage(SampleData.page([message(10), message(11)], true, true));
    expect(index.entries.map(t => t.sequence)).toEqual([10, 11]);
    expect(index.find("m10")).toBe(kept);
    index.rememberPage(SampleData.page([message(100)], true, true));
    index.rememberMessage(message(10));
    expect(index.find("m10")).toBe(kept);
  });

  it("forgets a kept entry once a page covers its place without it, a page ends before it, a rewind reaches it or the history empties", () => {
    const index = new MessageIndex();
    const keepFar = (sequence: number): void => {
      index.rememberPage(SampleData.page([message(sequence)], true, true));
      const entry = index.find(`m${sequence}`);
      if (Object.isNull(entry))
        throw new Error("Missing index entry");
      entry.controls = changed();
      index.rememberPage(SampleData.page([message(500)], true, true));
    };
    keepFar(10);
    index.rememberPage(SampleData.page([message(9), message(11)], true, true));
    expect(index.find("m10")).toBeNull();
    keepFar(20);
    keepFar(30);
    index.rememberPage(SampleData.page([message(25)], false, true));
    expect([index.find("m20"), index.find("m30")?.sequence]).toEqual([null, 30]);
    index.rememberPage(SampleData.page([message(26)], true, false));
    expect(index.find("m30")).toBeNull();
    keepFar(40);
    index.removeFrom(40);
    expect(index.find("m40")).toBeNull();
    keepFar(50);
    index.rememberPage(SampleData.page([], false, false));
    expect(index.find("m50")).toBeNull();
  });

  it("keeps controls for a message it holds no entry for and hands the entry back with the message's page", () => {
    const index = new MessageIndex();
    const controls = changed();
    index.rememberPage(SampleData.page([message(100), message(101)], true, true));

    index.keep(message(10), controls);

    expect([index.find("m10")?.controls, index.entries.map(t => t.sequence)]).toEqual([controls, [100, 101]]);
    index.rememberPage(SampleData.page([message(10), message(11)], true, true));
    expect(index.find("m10")?.controls).toBe(controls);
    expect(index.entries.map(t => t.sequence)).toEqual([10, 11]);
  });
});
