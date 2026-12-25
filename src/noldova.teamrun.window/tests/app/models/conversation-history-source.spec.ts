/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed } from "@angular/core";

import { Message, MessageAuthor, MessagePage, MessageStatus } from "@noldova/teamrun.protocol";
import type { IVirtualListObserver } from "@noldova/ui.components.angular";

import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { HistoryRead } from "../../../src/app/enums/history-read";
import { HistoryReadException } from "../../../src/app/exceptions/history-read.exception";
import { ConversationHistorySource } from "../../../src/app/models/conversation-history-source";
import { Resources } from "../../../src/resources";

class ChangeLog implements IVirtualListObserver {
  public readonly changes: string[] = [];

  public onInserted(at: number, count: number): void {
    this.changes.push(`+${at}:${count}`);
  }

  public onRemoved(at: number, count: number): void {
    this.changes.push(`-${at}:${count}`);
  }

  public onUpdated(at: number, count: number): void {
    this.changes.push(`~${at}:${count}`);
  }

  public onSwapped(at: number): void {
    this.changes.push(`=${at}`);
  }
}

describe("ConversationHistorySource", () => {
  const kept = new AbortController().signal;
  const message = (sequence: number, status: MessageStatus = MessageStatus.Completed): Message =>
    SampleData.withStatus(new Message(`m${sequence}`, "c1", sequence, MessageAuthor.User, null, MessageStatus.Completed, [], null, SampleData.timestamp, null,
      SampleData.timestamp), status);
  const range = (start: number, end: number): Message[] => Array.from({ length: end - start }, (_, index) => message(start + index));
  const page = (messages: readonly Message[], count: number): MessagePage => new MessagePage(messages, (messages[0]?.sequence ?? 0) > 0,
    (messages.at(-1)?.sequence ?? count) < count - 1, count);

  it("stands for the whole conversation from its first page, and keys each row by its message's id", () => {
    const source = new ConversationHistorySource(page(range(8, 10), 10), () => Promise.resolve([]));

    expect(source.length()).toBe(10);
    expect(source.keyOf(message(7))).toBe("m7");
    expect(source.find("m9")?.sequence).toBe(9);
    expect(source.find("m0")).toBeNull();
    expect(source.heldAt(9)?.id).toBe("m9");
    expect(source.heldAt(0)).toBeNull();
    expect(source.held.map(t => t.id)).toEqual(["m8", "m9"]);
  });

  it("swaps messages it holds for other forms of them, without a read or an update, and leaves out one it doesn't hold or whose place another took", () => {
    const source = new ConversationHistorySource(page(range(6, 10), 10), () => Promise.resolve([]));
    const log = new ChangeLog();
    source.observe(log);
    const revision = source.revision();
    const [short, replaced] = [message(7), message(8)];
    source.swap([message(2)]);
    source.upsert(new Message("other", "c1", 8, MessageAuthor.User, null, MessageStatus.Completed, [], null, SampleData.timestamp, null, SampleData.timestamp));

    source.swap([short, replaced, message(2)]);

    expect([source.heldAt(7) === short, source.heldAt(8)?.id, source.heldAt(2)]).toEqual([true, "other", null]);
    expect([source.revision() - revision, log.changes]).toEqual([2, ["~8:1", "=7"]]);
  });

  it("knows the rows its views draw and whether one holds a selection, until a view leaves", () => {
    const source = new ConversationHistorySource(page(range(0, 10), 10), () => Promise.resolve([]));
    const leave = source.keepAround(() => [1, 2]);
    source.keepAround(() => [5]);
    const plain = [source.drawnRows(), source.hasSelection()];
    const leaveSelected = source.keepAround(() => [7], () => true);
    const selected = [source.drawnRows(), source.hasSelection()];
    leave();
    leaveSelected();

    expect([plain, selected, [source.drawnRows(), source.hasSelection()]]).toEqual([[[1, 2, 5], false], [[1, 2, 5, 7], true], [[5], false]]);
  });

  it("tells a reader of one place, message or question only of changes that touch it", async () => {
    const answer = new Message("m21", "c1", 21, MessageAuthor.Provider, "m20", MessageStatus.Completed, [], SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, SampleData.timestamp);
    const source = new ConversationHistorySource(page([message(20), answer], 100), (start, end) => Promise.resolve(range(start, end)));
    const worked: string[] = [];
    const near = computed(() => {
      worked.push("near");
      return [source.rowAt(20), source.rowOf("m21"), ...source.answersTo("m20"), source.rowAt(22)].map(t => t?.id ?? null);
    });
    const outside = [source.rowOf("m70"), source.stretchOf(message(70)), source.isInside(-1), source.isInside(99), source.isInside(100)];
    const first = near();
    await source.readAsync(60, 80);
    const afterFar = [near(), worked.length, source.rowOf("m70")?.id];
    await source.readAsync(22, 24);

    expect(outside).toEqual([null, null, false, true, false]);
    expect(first).toEqual(["m20", "m21", "m21", null]);
    expect(afterFar).toEqual([first, 1, "m70"]);
    expect([near(), worked.length]).toEqual([["m20", "m21", "m21", "m22"], 2]);
  });

  it("lists a question's answers by their places as they come, change and go", () => {
    const answer = (sequence: number): Message => new Message(`m${sequence}`, "c1", sequence, MessageAuthor.Provider, "m0", MessageStatus.Completed, [],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp);
    const source = new ConversationHistorySource(page([message(0), answer(4)], 5), () => Promise.resolve([]));
    const placesOf = (): readonly number[] => source.answersTo("m0").map(t => t.sequence);
    const places = [placesOf()];
    source.upsert(answer(2));
    places.push(placesOf());
    source.upsert(answer(4));
    places.push(placesOf());
    source.removeFrom(3);
    places.push(placesOf());
    source.removeFrom(1);
    places.push(placesOf());

    expect(places).toEqual([[4], [2, 4], [2, 4], [2], []]);
  });

  it("finds the stretch of a message whose copy names an older place", () => {
    const source = new ConversationHistorySource(page(range(0, 3), 3), () => Promise.resolve([]));
    source.place([new Message("new", "c1", 1, MessageAuthor.User, null, MessageStatus.Completed, [], null, SampleData.timestamp, null, SampleData.timestamp),
      message(1).withSequence(2), message(2).withSequence(3)]);

    expect(source.stretchOf(message(1))?.messages().map(t => t.id)).toContain("m1");
  });

  it("serves the rows it holds without reading, and reads the others once", async () => {
    const reads: string[] = [];
    const source = new ConversationHistorySource(page(range(8, 10), 10), (start, end) => {
      reads.push(`${start}-${end}`);
      return Promise.resolve(range(start, end));
    });

    expect((await source.readAsync(8, 10)).map(t => t.id)).toEqual(["m8", "m9"]);
    expect((await source.readAsync(0, 3)).map(t => t.id)).toEqual(["m0", "m1", "m2"]);
    expect((await source.readAsync(1, 3)).map(t => t.id)).toEqual(["m1", "m2"]);
    expect(reads).toEqual(["0-3"]);
  });

  it("reads only the rows of a range it doesn't hold, each gap once, and serves the range whole with the rows it held", async () => {
    const reads: string[] = [];
    const held = [...range(2, 4), ...range(6, 8)];
    const source = new ConversationHistorySource(page(held, 10), (start, end) => {
      reads.push(`${start}-${end}`);
      return Promise.resolve(range(start, end));
    });

    const rows = await source.readAsync(0, 10);

    expect(rows.map(t => t.id)).toEqual(range(0, 10).map(t => t.id));
    expect([rows[2], rows[7]]).toEqual([held[0], held[3]]);
    expect([rows[2] === held[0], rows[7] === held[3]]).toEqual([true, true]);
    expect(reads).toEqual(["0-2", "4-6", "8-10"]);
  });

  it("tells which rows it kept from the gaps it read before a later gap's read failed, and reads only the failed gap again", async () => {
    const reads: string[] = [];
    const told: string[][] = [];
    let fails = true;
    const source = new ConversationHistorySource(page(range(2, 4), 10), (start, end) => {
      reads.push(`${start}-${end}`);
      return start === 4 && fails ? Promise.reject(new Error("The chat can't be read.")) : Promise.resolve(range(start, end));
    }, messages => told.push(messages.map(t => t.id)));

    await expect(source.readAsync(0, 6)).rejects.toThrow("The chat can't be read.");
    const afterFailure = [...told];
    fails = false;
    const rows = await source.readAsync(0, 6);

    expect(afterFailure).toEqual([["m0", "m1"]]);
    expect(told).toEqual([["m0", "m1"], ["m4", "m5"]]);
    expect(reads).toEqual(["0-2", "4-6", "4-6"]);
    expect(rows.map(t => t.id)).toEqual(range(0, 6).map(t => t.id));
  });

  it("fails a read whose messages are not the range's, in order", async () => {
    const answers: Message[][] = [[message(0), message(2)], [message(0)]];
    const source = new ConversationHistorySource(page([], 10), () => Promise.resolve(answers.shift() ?? []));

    await expect(source.readAsync(0, 2)).rejects.toThrow("The messages from 0 to 1 did not come back in order.");
    await expect(source.readAsync(0, 2)).rejects.toBeInstanceOf(HistoryReadException);
    await expect(source.readAsync(0, 2)).rejects.toMatchObject({ start: 0, end: 2 });
    expect(source.find("m0")).toBeNull();
  });

  it("stops an earlier read once every row that wanted it is left, holds nothing of it, and keeps it while one still does", async () => {
    const aborts: AbortSignal[] = [];
    const answers: (() => void)[] = [];
    const source = new ConversationHistorySource(page(range(90, 100), 100), (start, end, abort) => new Promise((resolve, reject) => {
      aborts.push(abort);
      answers.push(() => abort.aborted ? reject(new Error("The rows were left.")) : resolve(range(start, end)));
    }));
    const [first, second, last, elsewhere] = [new AbortController(), new AbortController(), new AbortController(), new AbortController()];

    const shared = source.readEarlierAsync(60, 90, first.signal);
    const joined = source.readEarlierAsync(40, 80, second.signal);
    const apart = source.readEarlierAsync(20, 50, elsewhere.signal);
    first.abort();
    const replaced = source.readEarlierAsync(60, 90, last.signal);
    second.abort();
    await Promise.resolve();
    const wanted = aborts[0]?.aborted;
    last.abort();
    await Promise.resolve();
    const unwanted = aborts[0]?.aborted;
    elsewhere.abort();
    answers[0]?.();
    await expect(shared).rejects.toThrow("The rows were left.");
    await Promise.all([joined, apart, replaced]);

    expect([wanted, unwanted, aborts.length]).toEqual([false, true, 1]);
    expect(source.held.at(0)?.sequence).toBe(90);
  });

  it("reads one earlier page at a time, so that a read asked for meanwhile never takes the same rows again", async () => {
    const reads: string[] = [];
    const answers: (() => void)[] = [];
    const source = new ConversationHistorySource(page(range(90, 100), 100), (start, end, _abort, read) => {
      if (read === HistoryRead.Block)
        return Promise.resolve(range(start, end));
      reads.push(`${start}-${end}`);
      return new Promise(resolve => answers.push(() => resolve(range(start, end))));
    });

    const first = source.readEarlierAsync(60, 90, kept);
    await source.readAsync(55, 90);
    const second = source.readEarlierAsync(25, 55, kept);
    const inside = source.readEarlierAsync(40, 70, kept);
    expect(reads).toEqual(["60-90"]);
    answers[0]?.();
    await Promise.all([first, inside]);
    await source.readAsync(50, 55);
    const third = source.readEarlierAsync(20, 50, kept);
    expect(reads).toEqual(["60-90", "25-55"]);
    answers[1]?.();
    await Promise.all([second, third]);

    expect(reads).toEqual(["60-90", "25-55"]);
    expect(source.held.at(0)?.sequence).toBe(25);
  });

  it("reads only the rows missing just before a run, also those still missing after it waited for another read", async () => {
    const reads: string[] = [];
    let answer: () => void = () => undefined;
    const source = new ConversationHistorySource(page(range(80, 90), 90), (start, end, _abort, read) => {
      if (read !== HistoryRead.Block)
        reads.push(`${start}-${end}`);
      return read === HistoryRead.Block || reads.length > 1
        ? Promise.resolve(range(start, end))
        : new Promise(resolve => answer = () => resolve(range(start, end)));
    });
    await source.readAsync(50, 60);

    const first = source.readEarlierAsync(40, 80, kept);
    const second = source.readEarlierAsync(10, 50, kept);
    await source.readAsync(20, 35);
    expect(reads).toEqual(["60-80"]);
    answer();
    await Promise.all([first, second]);

    expect(reads).toEqual(["60-80", "35-50"]);
    expect(source.held.map(t => t.sequence)).toEqual(range(20, 90).map(t => t.sequence));
  });

  it("holds an earlier page cut short, and reads again after a page that failed or came back empty", async () => {
    const answers: (readonly Message[] | null)[] = [range(5, 8), null, [], range(0, 5)];
    const source = new ConversationHistorySource(page(range(8, 10), 10), () => {
      const answer = answers.shift() ?? null;
      return Object.isNull(answer) ? Promise.reject(new Error("The chat can't be read.")) : Promise.resolve(answer);
    });

    await source.readEarlierAsync(0, 8, kept);
    expect(source.held.at(0)?.sequence).toBe(5);
    const failed = expect(source.readEarlierAsync(0, 5, kept)).rejects.toThrow("The chat can't be read.");
    const next = expect(source.readEarlierAsync(0, 5, kept)).rejects.toBeInstanceOf(HistoryReadException);
    await Promise.all([failed, next]);
    await source.readEarlierAsync(0, 5, kept);

    expect(source.held.map(t => t.sequence)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("reads the later rows missing after a row up to the next one it holds, one later read at a time, and none for a left read or past the last row", async () => {
    const reads: string[] = [];
    let answer: () => void = () => undefined;
    const source = new ConversationHistorySource(page(range(0, 3), 20), (start, end, _abort, read) => {
      if (read !== HistoryRead.Block)
        reads.push(`${start}-${end}`);
      return read === HistoryRead.Block || reads.length > 1
        ? Promise.resolve(reads.length > 2 ? [] : range(start, end))
        : new Promise(resolve => answer = () => resolve(range(start, end)));
    });
    await source.readAsync(8, 10);
    const left = new AbortController();
    left.abort();

    const first = source.readLaterAsync(3, 12, kept);
    const second = source.readLaterAsync(3, 12, kept);
    answer();
    await Promise.all([first, second]);
    await source.readLaterAsync(10, 12, left.signal);
    await source.readLaterAsync(20, 25, kept);
    await source.readLaterAsync(10, 12, kept);
    await source.readLaterAsync(12, 14, kept);

    expect(reads).toEqual(["3-8", "10-12", "12-14"]);
    expect(source.held.map(t => t.sequence)).toEqual(range(0, 12).map(t => t.sequence));
  });

  it("holds the later rows that a short read brought first, and reads the rest when asked again", async () => {
    const reads: string[] = [];
    const source = new ConversationHistorySource(page(range(0, 3), 20), (start, end, _abort, read) => {
      reads.push(`${read} ${start}-${end}`);
      return Promise.resolve(range(start, Math.min(start + 4, end + 1)));
    });

    await source.readLaterAsync(3, 10, kept);
    const first = source.held.length;
    await source.readLaterAsync(7, 10, kept);

    expect(reads).toEqual(["Later 3-10", "Later 7-10"]);
    expect([first, ...source.held.map(t => t.sequence)]).toEqual([7, ...range(0, 10).map(t => t.sequence)]);
  });

  it("says of each read whether it's for rows drawn as they come in, for those before a row or for those after one", async () => {
    const reads: string[] = [];
    const source = new ConversationHistorySource(page(range(40, 50), 100), (start, end, _abort, read) => {
      reads.push(read);
      return Promise.resolve(range(start, end));
    });

    await source.readAsync(10, 12);
    await source.readEarlierAsync(38, 40, kept);
    await source.readLaterAsync(50, 52, kept);

    expect(reads).toEqual(Object.values(HistoryRead));
  });

  it("reads the later rows itself when the read it waited for was left", async () => {
    const first = new DeferredResponse();
    let count = 0;
    const source = new ConversationHistorySource(page(range(0, 3), 20), (start, end) =>
      count++ === 0 ? first.promise.then(() => range(start, end)) : Promise.resolve(range(start, end)));

    const left = expect(source.readLaterAsync(3, 6, new AbortController().signal)).rejects.toThrow("The read was left.");
    const waiting = source.readLaterAsync(3, 6, kept);
    first.reject(new Error("The read was left."));
    await Promise.all([left, waiting]);

    expect([count, source.held.length]).toEqual([2, 6]);
  });

  it("keeps a row a change reached during a read, and holds no row a removal took meanwhile", async () => {
    let answer: (messages: readonly Message[]) => void = () => undefined;
    const source = new ConversationHistorySource(page([], 3), () => new Promise(resolve => answer = resolve));
    const reading = source.readAsync(0, 3);
    const running = message(1, MessageStatus.Running);

    source.upsert(running);
    source.removeFrom(2);
    answer(range(0, 3));

    expect((await reading)[1]).toBe(running);
    expect(source.find("m2")).toBeNull();
    expect((await source.readAsync(0, 2)).map(t => t.id)).toEqual(["m0", "m1"]);
  });

  it("adds rows up to a message past its last row, and reports a change to a row before it", () => {
    const source = new ConversationHistorySource(page(range(8, 10), 10), () => Promise.resolve([]));
    const log = new ChangeLog();
    source.observe(log);
    const running = message(9, MessageStatus.Running);

    source.upsert(message(10));
    source.upsert(message(13));
    source.upsert(running);

    expect(log.changes).toEqual(["+10:1", "+11:3", "~9:1"]);
    expect(source.length()).toBe(14);
    expect(source.find("m9")).toBe(running);
  });

  it("puts new rows before the ones that wait as one insertion, and those keep their keys and rows", () => {
    const source = new ConversationHistorySource(page(range(0, 6), 6), () => Promise.resolve([]));
    const log = new ChangeLog();
    source.observe(log);
    const before = source.revision();
    source.place([message(40).withSequence(4), message(41).withSequence(5), message(4).withSequence(6), message(5).withSequence(7)]);

    expect(log.changes).toEqual(["+4:2"]);
    expect(source.revision()).toBe(before + 1);
    expect(source.held.map(t => `${t.sequence}:${t.id}`)).toEqual(["0:m0", "1:m1", "2:m2", "3:m3", "4:m40", "5:m41", "6:m4", "7:m5"]);
  });

  it("puts new rows before waiting ones it hasn't loaded as one insertion too", () => {
    const source = new ConversationHistorySource(page(range(4, 6), 6), () => Promise.resolve([]));
    const log = new ChangeLog();
    source.observe(log);
    source.place([message(40).withSequence(2), message(2).withSequence(3), message(3).withSequence(4), message(4).withSequence(5), message(5).withSequence(6)]);

    expect(log.changes).toEqual(["+2:1"]);
    expect(source.held.map(t => `${t.sequence}:${t.id}`)).toEqual(["2:m40", "3:m2", "4:m3", "5:m4", "6:m5"]);
  });

  it("reports the moved rows as changed when their order changed, when nothing was added, and when a reader holds an older end", () => {
    const source = new ConversationHistorySource(page(range(0, 4), 4), () => Promise.resolve([]));
    const log = new ChangeLog();
    source.observe(log);
    const moved = [message(3).withSequence(2), message(2).withSequence(3)];
    source.place(moved);
    source.place([message(2).withSequence(2), message(3), message(4)]);
    source.place([message(9).withSequence(5)]);

    expect(log.changes).toEqual(["~2:2", "+4:1", "~2:3", "+5:1"]);
    expect(source.length()).toBe(6);
    expect(source.held.map(t => t.id)).toEqual(["m0", "m1", "m2", "m3", "m4", "m9"]);
  });

  it("keeps a held row at its place when a change of it still names an older one", () => {
    const source = new ConversationHistorySource(page(range(0, 3), 3), () => Promise.resolve([]));
    source.place([message(9).withSequence(1), message(1).withSequence(2), message(2).withSequence(3)]);
    source.upsert(message(1, MessageStatus.Failed));

    expect(source.held.map(t => `${t.sequence}:${t.id}:${t.status}`)).toEqual(["0:m0:Completed", "1:m9:Completed", "2:m1:Failed", "3:m2:Completed"]);
  });

  it("holds only a page read again, and has the list read its rows again, as many as the page counts", async () => {
    const reads: string[] = [];
    const source = new ConversationHistorySource(page(range(8, 10), 10), (start, end) => {
      reads.push(`${start}-${end}`);
      return Promise.resolve(range(start, end));
    });
    const log = new ChangeLog();
    source.observe(log);
    const running = message(11, MessageStatus.Running);

    source.refresh(page([message(10), running], 12));
    source.refresh(page([message(5)], 6));
    source.refresh(page([], 0));

    expect(log.changes).toEqual(["+10:2", "~0:10", "-6:6", "~0:6", "-0:6"]);
    expect(source.length()).toBe(0);
    source.refresh(page(range(0, 2), 2));
    expect(source.held.map(t => t.id)).toEqual(["m0", "m1"]);
    expect((await source.readAsync(0, 2)).map(t => t.id)).toEqual(["m0", "m1"]);
    expect(reads).toEqual([]);
  });

  it("holds the newest page only once it holds every row of the conversation's last page, read or added, and for a conversation shorter than a page", async () => {
    const size = Resources.messagePageSize;
    const count = 3 * size;
    const source = new ConversationHistorySource(page(range(10, 10 + size), count), (start, end) => Promise.resolve(range(start, end)));

    expect(source.holdsNewest()).toBe(false);
    await source.readAsync(count - size, count - 1);
    expect(source.holdsNewest()).toBe(false);
    await source.readAsync(count - 1, count);
    expect(source.holdsNewest()).toBe(true);
    source.upsert(message(count));
    expect(source.holdsNewest()).toBe(true);
    expect(new ConversationHistorySource(page(range(0, 3), 3), () => Promise.resolve([])).holdsNewest()).toBe(true);
    expect(new ConversationHistorySource(page(range(1, 3), 3), () => Promise.resolve([])).holdsNewest()).toBe(false);
  });

  it("counts each change to the rows it holds, and not a removal past its last row", () => {
    const source = new ConversationHistorySource(page(range(8, 10), 10), () => Promise.resolve([]));
    const revisions = [source.revision()];

    source.upsert(message(9, MessageStatus.Running));
    revisions.push(source.revision());
    source.refresh(page(range(8, 11), 11));
    revisions.push(source.revision());
    source.removeFrom(9);
    revisions.push(source.revision());
    source.removeFrom(12);
    revisions.push(source.revision());

    expect(revisions).toEqual([0, 1, 2, 3, 3]);
  });

  it("removes the rows from a sequence on, and returns the ids of those it held", () => {
    const source = new ConversationHistorySource(page(range(8, 10), 10), () => Promise.resolve([]));
    const log = new ChangeLog();
    source.observe(log);

    expect(source.removeFrom(5)).toEqual(["m8", "m9"]);
    expect(source.removeFrom(5)).toEqual([]);
    expect(log.changes).toEqual(["-5:5"]);
    expect(source.length()).toBe(5);
  });

  it("forgets the rows far from its last read once it holds more than a thousand, but keeps the newest page", async () => {
    const source = new ConversationHistorySource(page(range(2950, 3000), 3000), (start, end) => Promise.resolve(range(start, end)));
    source.upsert(message(2200));

    for (let start = 0; start < 1100; start += 50)
      await source.readAsync(start, start + 50);

    expect(source.find("m49")).toBeNull();
    expect(source.find("m50")?.sequence).toBe(50);
    expect(source.find("m1099")?.sequence).toBe(1099);
    expect(source.find("m2200")).toBeNull();
    expect(source.find("m2950")?.sequence).toBe(2950);
  });

  it("holds no more than a thousand rows before the page drawn last, and the rows after its start, while messages keep coming and nothing is read", () => {
    const reads: number[] = [];
    const source = new ConversationHistorySource(page(range(2950, 3000), 3000), (start, end) => {
      reads.push(start);
      return Promise.resolve(range(start, end));
    });
    const held: number[] = [];

    for (let sequence = 3000; sequence < 6000; sequence++) {
      source.upsert(message(sequence));
      source.knownAt(sequence);
      held.push(source.held.length);
    }

    expect([reads, Math.max(...held), held.at(-1)]).toEqual([[], 1_051, 1_050]);
    expect(["m4949", "m4950", "m5999"].map(t => source.find(t)?.sequence)).toEqual([undefined, 4950, 5999]);
  });

  it("keeps every row between the ends of a view's selection while messages keep coming, until the selection goes", async () => {
    const source = new ConversationHistorySource(page(range(9950, 10_000), 10_000), (start, end) => Promise.resolve(range(start, end)));
    let isSelected = true;
    source.keepAround(() => [100, 5000], () => isSelected);
    for (let start = 0; start < 6000; start += 50)
      await source.readAsync(start, start + 50);
    const heldOf = (): readonly (number | undefined)[] => ["m100", "m2500", "m3999", "m5000"].map(t => source.find(t)?.sequence);
    source.upsert(message(10_000));
    const whileSelected = heldOf();
    isSelected = false;
    source.upsert(message(10_001));

    expect([whileSelected, heldOf()]).toEqual([[100, 2500, 3999, 5000], [100, undefined, undefined, 5000]]);
  });

  it("keeps the rows around each row a view draws while messages keep coming, until the view lets them go", async () => {
    const source = new ConversationHistorySource(page(range(4950, 5000), 5000), (start, end) => Promise.resolve(range(start, end)));
    const release = source.keepAround(() => [100, 1200]);
    for (let start = 0; start < 3000; start += 50)
      await source.readAsync(start, start + 50);
    const heldOf = (): readonly (number | undefined)[] => ["m0", "m1949", "m1950", "m2999", "m4950"].map(t => source.find(t)?.sequence);

    for (let sequence = 5000; sequence < 5100; sequence++)
      source.upsert(message(sequence));
    const whileDrawn = heldOf();
    release();
    source.upsert(message(5100));

    expect([whileDrawn, heldOf()]).toEqual([[0, 1949, 1950, 2999, undefined], [undefined, undefined, 1950, 2999, undefined]]);
    expect(source.find("m5051")?.sequence).toBe(5051);
  });

  it("gives the rows it holds without reading, and nothing for the others", () => {
    const reads: string[] = [];
    const source = new ConversationHistorySource(page(range(8, 10), 10), (start, end) => {
      reads.push(`${start}-${end}`);
      return Promise.resolve(range(start, end));
    });

    expect(source.knownAt(9)?.id).toBe("m9");
    expect(source.knownAt(7)).toBeUndefined();
    expect(reads).toEqual([]);
  });

  it("measures from the page the list drew last out of held rows, and not from one it doesn't hold", () => {
    const source = new ConversationHistorySource(page(range(2950, 3000), 3000), (start, end) => Promise.resolve(range(start, end)));

    source.knownAt(2999);
    source.knownAt(10);

    expect([2999, 2950, 2949, 10].map(t => source.distanceOf(t))).toEqual([0, 0, 1, 2940]);
  });

  it("keeps the rows around the place drawn from held rows when a reply far from it reads its earlier ones", async () => {
    const source = new ConversationHistorySource(page(range(4950, 5000), 5000), (start, end) => Promise.resolve(range(start, end)));
    await source.readAsync(3000, 3050);
    for (let before = 1050; before > 100; before -= 50)
      await source.readEarlierAsync(before - 50, before, kept);

    source.knownAt(1020);
    await source.readEarlierAsync(4850, 4950, kept);

    expect(["m1020", "m100", "m3000", "m4850"].map(t => source.find(t)?.sequence)).toEqual([1020, 100, undefined, 4850]);
  });

  it("keeps the rows near the newest place asked for, also when a read of an older place ends after it", async () => {
    const answers: (() => void)[] = [];
    let isHeldBack = false;
    const source = new ConversationHistorySource(page(range(2950, 3000), 3000), (start, end) => {
      const rows = range(start, end);
      return isHeldBack ? new Promise(resolve => answers.push(() => resolve(rows))) : Promise.resolve(rows);
    });
    for (let start = 400; start < 2400; start += 50)
      await source.readAsync(start, start + 50);

    isHeldBack = true;
    const far = source.readAsync(0, 50);
    const near = source.readAsync(2400, 2450);
    const newest = source.readAsync(2450, 2500);
    for (const answer of answers)
      answer();
    const read = (await Promise.all([far, near, newest])).map(t => t.length);

    expect(read).toEqual([50, 50, 50]);
    expect(["m0", "m1449", "m1450", "m2399", "m2400", "m2499", "m2999"].map(t => source.find(t)?.sequence))
      .toEqual([undefined, undefined, 1450, 2399, 2400, 2499, 2999]);
  });

  it("keeps the rows the list comes straight back to, and not those of the far places it left, however often it jumps away", async () => {
    const blocks = new Map<number, DeferredResponse>();
    const source = new ConversationHistorySource(page(range(4950, 5000), 5000), async (start, end) => {
      await blocks.get(start)?.promise;
      return range(start, end);
    });
    for (let start = 3150; start < 4100; start += 50)
      await source.readAsync(start, start + 50);

    const distances: number[] = [];
    for (let start = 0; start < 1500; start += 100) {
      const firstBlock = new DeferredResponse();
      const lastBlock = new DeferredResponse();
      blocks.set(start, firstBlock).set(start + 50, lastBlock);
      const firstLeft = new AbortController();
      const lastLeft = new AbortController();
      const first = source.readAsync(start, start + 50, firstLeft.signal);
      const last = source.readAsync(start + 50, start + 100, lastLeft.signal);
      firstLeft.abort();
      firstBlock.resolve(null);
      await first;
      distances.push(source.distanceOf(4099));
      lastLeft.abort();
      lastBlock.resolve(null);
      await last;
      distances.push(source.distanceOf(4099));
    }

    expect(distances).toEqual(Array.from({ length: 15 }, (_, index) => [4000 - index * 100, 0]).flat());
    expect(source.held.map(t => t.sequence)).toEqual([...range(3150, 4100), ...range(4950, 5000)].map(t => t.sequence));
  });

  it("keeps the rows last in view and the ones just read when a reply far from them reads its earlier ones while the list waits for another place", async () => {
    const block = new DeferredResponse();
    const source = new ConversationHistorySource(page(range(4950, 5000), 5000), async (start, end) => {
      if (start === 0)
        await block.promise;
      return range(start, end);
    });
    for (let start = 3000; start < 4100; start += 50)
      await source.readAsync(start, start + 50);

    const away = source.readAsync(0, 50, kept);
    await source.readEarlierAsync(1950, 2000, kept);

    expect(["m1950", "m1999", "m3000", "m3050", "m4099", "m4999"].map(t => source.find(t)?.sequence)).toEqual([1950, 1999, undefined, 3050, 4099, 4999]);
    block.resolve(null);
    await away;
  });
});
