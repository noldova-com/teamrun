/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { BackgroundTask, BackgroundTaskStatus, Message, MessageAuthor, MessageStatus } from "@noldova/teamrun.protocol";

import { LiveReplies } from "../../../src/app/models/live-replies";
import { ChatDetails } from "../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { FormatterService } from "../../../src/app/services/formatter.service";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("LiveReplies", () => {
  const at = (second: number): string => new Date(Date.parse(SampleData.timestamp) + second * 1_000).toISOString();
  const reply = (id: string, chatId: string, status: MessageStatus, started: number | null): Message => {
    const isOpen = [MessageStatus.Pending, MessageStatus.Running, MessageStatus.AwaitingApproval].includes(status);
    return new Message(id, chatId, 1, MessageAuthor.Provider, "m0", status, [], SampleData.provenance, at(0), Object.isNull(started) ? null : at(started),
      isOpen ? null : at(60));
  };
  const task = (messageId: string, chatId: string): BackgroundTask =>
    new BackgroundTask(`b-${messageId}`, chatId, messageId, "codex", "npm test", BackgroundTaskStatus.Running, null, at(0), null, "");
  let context: FakeWindowPartContext;
  let tasks: readonly BackgroundTask[];
  let asked: string[];
  let live: LiveReplies;

  beforeEach(() => {
    context = SampleData.createContext();
    ChatDetails.register(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    tasks = [];
    asked = [];
    live = new LiveReplies(TestBed.inject(FormatterService), chatId => {
      asked.push(chatId);
      return tasks.filter(t => t.chatId === chatId);
    });
  });

  afterEach(() => {
    ChatDetails.release(context);
    ChatStoreService.release(context);
  });

  it("counts a reply that runs or asks for a permission as working, and an ended one as not", () => {
    const replies = [reply("m1", "c1", MessageStatus.Running, 5), reply("m2", "c1", MessageStatus.AwaitingApproval, 10),
      reply("m3", "c1", MessageStatus.Completed, 15)];

    expect(live.workingIn(replies).map(t => t.id)).toEqual(["m1", "m2"]);
  });

  it("counts an ended reply as working while a background command or task it started runs", () => {
    tasks = [task("m1", "c1")];

    expect(live.workingIn([reply("m1", "c1", MessageStatus.Completed, 5), reply("m2", "c1", MessageStatus.Failed, 10)]).map(t => t.id)).toEqual(["m1"]);
  });

  it("leaves out a reply that waits for its turn, even with a running background command", () => {
    tasks = [task("m1", "c1")];

    expect(live.workingIn([reply("m1", "c1", MessageStatus.Pending, null)])).toEqual([]);
  });

  it("reads the running work of each chat once, and only the work of that chat", () => {
    tasks = [task("m2", "c1"), task("m3", "c2"), task("m4", "c3")];
    const working = live.workingIn([reply("m1", "c1", MessageStatus.Completed, 5), reply("m2", "c1", MessageStatus.Completed, 10),
      reply("m3", "c2", MessageStatus.Completed, 15)]);

    expect([working.map(t => t.id), asked]).toEqual([["m2", "m3"], ["c1", "c2"]]);
  });

  it("starts from the first start of all the replies while one of them works", () => {
    tasks = [task("m2", "c1")];

    expect(live.startedIn([reply("m1", "c1", MessageStatus.Completed, 5), reply("m2", "c1", MessageStatus.Completed, 20),
      reply("m3", "c1", MessageStatus.Pending, null)])).toBe(Date.parse(at(5)));
  });

  it("has no start once every reply and its work ended", () => {
    expect(live.startedIn([reply("m1", "c1", MessageStatus.Completed, 5), reply("m2", "c1", MessageStatus.Completed, 20)])).toBeNull();
  });

  it("has no start while the only reply with running work never started", () => {
    tasks = [task("m1", "c1")];

    expect(live.startedIn([reply("m1", "c1", MessageStatus.Cancelled, null)])).toBeNull();
  });
});
