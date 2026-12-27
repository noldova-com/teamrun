/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";
import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { DetailKind, Message, MessageAuthor, MessagePage, MessageStatus } from "@noldova/teamrun.protocol";

import { ConversationHistorySource } from "../../../src/app/models/conversation-history-source";
import { HeaderGroups } from "../../../src/app/models/header-groups";
import { MessageHeaders } from "../../../src/app/models/message-headers";
import { NameFolds } from "../../../src/app/models/name-folds";
import { ReplyGroups } from "../../../src/app/models/reply-groups";
import { SourceChoices } from "../../../src/app/models/source-choices";
import { SourceLabels } from "../../../src/app/models/source-labels";
import { SourceRows } from "../../../src/app/models/source-rows";
import { WorkRun } from "../../../src/app/models/work-run";
import { BackgroundTaskStoreService } from "../../../src/app/services/background-task-store.service";
import { ChatDetails } from "../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { FormatterService } from "../../../src/app/services/formatter.service";
import { OrganizationCatalog } from "../../../src/app/services/organization-catalog";
import { Resources } from "../../../src/resources";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { Required } from "../../fixtures/required.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("HeaderGroups", () => {
  const at = SampleData.timestamp;
  const reply = (sequence: number, text: string = `Step ${sequence} is done.`): Message => new Message(`m${sequence}`, "c3", sequence, MessageAuthor.Provider, null,
    MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, text)], SampleData.provenance, at, at, at, [], "lead", "Lead", [], null);
  const asked = (sequence: number): Message => new Message(`m${sequence}`, "c3", sequence, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Go on.")], null, at, null, at);
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let source: ConversationHistorySource;
  let groups: HeaderGroups;
  let folds: NameFolds;
  let isReaderAtEnd: WritableSignal<boolean>;

  const build = (messages: readonly Message[], count: number): void => {
    const formatter = TestBed.inject(FormatterService);
    source = new ConversationHistorySource(new MessagePage(messages, false, false, count),
      (start, end) => Promise.resolve(Array.from({ length: end - start }, (_, index) => reply(start + index))));
    const rows = new SourceRows(source, new SourceChoices(), store, formatter, new SourceLabels(store, OrganizationCatalog.of(context)),
      () => false, t => FormatterService.wakeReceivedOf(t), () => [], () => true, () => false);
    const headers = new MessageHeaders(store, formatter, TestBed.inject(BackgroundTaskStoreService));
    groups = new HeaderGroups(rows, new ReplyGroups(t => source.rowAt(t), t => rows.isWork(t), (before, t, beforeSteer) => headers.keepsName(before, t, beforeSteer),
      () => false), headers, formatter, () => false);
    folds = new NameFolds(rows, groups, formatter, new SourceChoices(), isReaderAtEnd);
  };
  const quiet = (sequence: number): Message => reply(sequence).withDetails([SampleData.detail(0, DetailKind.Reasoning, "I look at it.")]);
  const isFolded = (sequence: number): boolean => folds.foldsWhole(Required.of(source.heldAt(sequence)));
  const partAt = (sequence: number): readonly string[] => groups.partOf(Required.of(source.heldAt(sequence))).members.map(t => t.id);

  beforeEach(() => {
    context = SampleData.createContext();
    ChatDetails.register(context);
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    TestBed.configureTestingModule({
      providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider, BackgroundTaskStoreService.provider]
    });
    store = ChatStoreService.of(context);
    isReaderAtEnd = signal(true);
  });

  afterEach(() => {
    ChatDetails.release(context);
    ChatStoreService.release(context);
  });

  it("works out once for all replies under one name whether they're open", () => {
    build([asked(0), reply(1), reply(2), reply(3)], 4);
    const areOpen = (): readonly boolean[] => [1, 2, 3].map(t => folds.isOpen(Required.of(source.heldAt(t))));
    const isFirstOpen = folds.isOpen(reply(1));
    const ask = vi.spyOn(store, "steersOf");
    const before = areOpen();
    const asks = ask.mock.calls.length;
    ask.mockRestore();
    folds.setOpen(reply(2), true);

    expect([isFirstOpen, ...before]).toEqual([false, false, false, false]);
    expect(asks).toBe(0);
    expect(areOpen()).toEqual([true, true, true]);
  });

  it("opens and closes the name of a reply the chat doesn't hold on its own", () => {
    build([asked(0), reply(1)], 2);
    const unheld = reply(9);
    const isOpen = (): readonly boolean[] => [unheld, reply(1)].map(t => folds.isOpen(t));
    const before = isOpen();
    folds.setOpen(unheld, true);
    const opened = isOpen();
    folds.setOpen(unheld, false);

    expect([before, opened, isOpen()]).toEqual([[false, false], [true, false], [false, false]]);
  });

  it("keeps the parts of a stretch as they are while a page lands elsewhere, and works them out again once one of its messages changes", async () => {
    build([asked(0), reply(1), reply(2)], 100);
    const part = groups.partOf(reply(1));
    await source.readAsync(60, 63);
    const afterFar = groups.partOf(reply(1));
    source.upsert(reply(2, "It's out."));

    expect(afterFar).toBe(part);
    expect(groups.partOf(reply(1))).not.toBe(part);
    expect([partAt(1), partAt(61)]).toEqual([["m1", "m2"], ["m60", "m61", "m62"]]);
    expect(source.stretches().flatMap(t => groups.partsIn(t)).map(t => t.first.id)).toEqual(["m1", "m60"]);
  });

  it("joins the replies on both sides of a gap once the rows between them land, and tells where rows are unread until then", async () => {
    build([asked(0), reply(1), reply(4)], 6);
    const apart = [groups.partOf(reply(1)), groups.partOf(reply(4))].map(t => [t.unreadBefore, t.unreadAfter]);
    await source.readAsync(2, 6);

    expect(apart).toEqual([[null, 2], [4, 5]]);
    expect([partAt(1), groups.partOf(reply(4)).unreadAfter]).toEqual([["m1", "m2", "m3", "m4", "m5"], null]);
  });

  it("stands alone for a message it doesn't hold", () => {
    build([reply(0)], 1);
    const gone = reply(7);

    expect(groups.partOf(gone).members).toEqual([gone]);
    expect(groups.partHolding(new WorkRun(gone, [gone], false, () => []))).toBeNull();
    expect(folds.foldsWhole(gone)).toBe(true);
  });

  it("folds each reply that says something kept by the last text of its stretch the same while a page lands elsewhere", async () => {
    build([asked(0), reply(1), reply(2)], 100);
    const before = [1, 2].map(t => folds.foldsWhole(reply(t)));
    await source.readAsync(60, 63);

    expect([1, 2].map(t => folds.foldsWhole(reply(t)))).toEqual(before);
  });

  it("keeps the last reply shown when another joins while the reader is away from the end, and folds it once they're back", () => {
    build([asked(0), quiet(1), quiet(2)], 3);
    isReaderAtEnd.set(false);
    const folded = (): readonly boolean[] => [1, 2].map(isFolded);
    const alone = folded();
    source.upsert(quiet(3));
    const away = folded();
    isReaderAtEnd.set(true);

    expect([alone, away, folded()]).toEqual([[true, false], [true, false], [true, true]]);
  });

  it("folds a reply kept while the reader was away once they've been at the end, though nothing asked for it there", () => {
    build([asked(0), quiet(1)], 2);
    isReaderAtEnd.set(false);
    const alone = isFolded(1);
    source.upsert(quiet(2));
    const away = isFolded(1);
    isReaderAtEnd.set(true);
    const newest = isFolded(2);
    isReaderAtEnd.set(false);

    expect([alone, away, newest, isFolded(1), isFolded(2)]).toEqual([false, false, false, true, false]);
  });

  it("folds a reply that another joined at the end, when it's asked for again only once the reader is away", () => {
    build([asked(0), quiet(1)], 2);
    const alone = isFolded(1);
    source.upsert(quiet(2));
    isReaderAtEnd.set(false);

    expect([alone, isFolded(1)]).toEqual([false, true]);
  });
});
