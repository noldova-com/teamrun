/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessagePage, MessageStatus } from "@noldova/teamrun.protocol";

import { ConversationHistorySource } from "../../../src/app/models/conversation-history-source";
import { SourceChoices } from "../../../src/app/models/source-choices";
import { SourceLabels } from "../../../src/app/models/source-labels";
import { SourceRows } from "../../../src/app/models/source-rows";
import { ChatDetails } from "../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { FormatterService } from "../../../src/app/services/formatter.service";
import { OrganizationCatalog } from "../../../src/app/services/organization-catalog";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { HistorySamples } from "../../fixtures/history-samples.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("SourceRows", () => {
  const at = SampleData.timestamp;
  const reply = (id: string, sequence: number, inReplyTo: string | null, details: readonly MessageDetail[]): Message => new Message(id, "c3", sequence,
    MessageAuthor.Provider, inReplyTo, MessageStatus.Completed, details, SampleData.provenance, at, at, at, [], "lead", "Lead", [], null);
  let context: FakeWindowPartContext;
  let store: ChatStoreService;

  const rowsOf = (messages: readonly Message[]): SourceRows => {
    const source = new ConversationHistorySource(new MessagePage(messages, false, false, messages.length), () => Promise.resolve([]));
    return new SourceRows(source, new SourceChoices(), store, TestBed.inject(FormatterService), new SourceLabels(store, OrganizationCatalog.of(context)),
      () => false, t => FormatterService.wakeReceivedOf(t), () => [], () => true);
  };

  beforeEach(() => {
    context = SampleData.createContext();
    ChatDetails.register(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    store = ChatStoreService.of(context);
  });

  afterEach(() => {
    ChatDetails.release(context);
    ChatStoreService.release(context);
  });

  it("takes a reply that a command woke off the line only when the message it goes back to is held and on a line", () => {
    const woken = new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" }, at);
    const replies = [reply("m1", 1, "m0", [SampleData.detail(0, DetailKind.Text, "It's out.")]), reply("m2", 2, "m0", [woken]), reply("m3", 3, "m9", [woken]),
      reply("m4", 4, null, [woken])];
    const rows = rowsOf([HistorySamples.chatWake("m0", 0, null), ...replies]);

    expect(replies.map(t => rows.leavesLine(t))).toEqual([false, true, false, false]);
  });
});
