/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { Chat, MessagePageParams, MethodName } from "@noldova/teamrun.protocol";

import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { FakeClock } from "../../fixtures/fake-clock.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { ConversationComponent } from "../../../src/app/components/conversation/conversation.component";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ConversationLoader } from "../../../src/app/services/conversation-loader";
import { Resources } from "../../../src/resources";

describe("ConversationLoader", () => {
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let clock: FakeClock;
  let loader: ConversationLoader;

  const answerSecond = (answer: () => JsonValue | Promise<JsonValue>): void => {
    context.answer(MethodName.MessagePage, t => MessagePageParams.fromJson(t).chatId === "c2" ? answer() : SampleData.page([], false, false).toJson());
  };

  beforeEach(async () => {
    context = SampleData.createContext();
    context.hasDocuments.set(true);
    context.answer(MethodName.ChatList, () => [SampleData.conversation.toJson(),
      new Chat("c2", null, "Second", SampleData.timestamp, SampleData.timestamp).toJson()]);
    store = ChatStoreService.of(context);
    await store.initialize();
    clock = new FakeClock(0);
    loader = new ConversationLoader(store, clock);
  });

  afterEach(() => ChatStoreService.release(context));

  it("loads the page of a chat the person opens once the chat's messages are read, so its tab never shows empty", async () => {
    const page = new DeferredResponse();
    answerSecond(() => page.promise);
    store.conversationOpening("c2");
    const steps: string[] = [];
    const loaded = loader.loadAsync().then(t => {
      steps.push(`loaded ${String(store.isHistoryLoaded("c2"))}`);
      return t;
    });
    await import("../../../src/app/components/conversation/conversation.component");
    await new Promise<number>(resolve => requestAnimationFrame(resolve));
    steps.push("read");
    page.resolve(SampleData.page([], false, false).toJson());

    expect(await loaded).toBe(ConversationComponent);
    expect(steps).toEqual(["read", "loaded true"]);
    expect(clock.remaining).toEqual([]);
  });

  it("loads the page at once when the person opens no chat, as for a tab the window brings back", async () => {
    expect(await loader.loadAsync()).toBe(ConversationComponent);
    expect(clock.remaining).toEqual([]);
  });

  it("loads the page before the messages are read when no tab is open that could stay in view", async () => {
    const page = new DeferredResponse();
    answerSecond(() => page.promise);
    context.hasDocuments.set(false);
    store.conversationOpening("c2");
    context.hasDocuments.set(true);

    expect(await loader.loadAsync()).toBe(ConversationComponent);
    expect([store.isHistoryLoaded("c2"), clock.remaining]).toEqual([false, []]);
    page.resolve(SampleData.page([], false, false).toJson());
    await store.historyReadAsync("c2");
  });

  it("loads the page without the messages when they take longer than the window keeps the tab before in view", async () => {
    const page = new DeferredResponse();
    answerSecond(() => page.promise);
    store.conversationOpening("c2");
    const loading = loader.loadAsync();
    const waits = clock.remaining;
    clock.advance(Resources.openingReadPatienceMilliseconds);

    expect(await loading).toBe(ConversationComponent);
    expect([waits, store.isHistoryLoaded("c2")]).toEqual([[800], false]);
    page.resolve(SampleData.page([], false, false).toJson());
    await store.openingReadAsync();
  });

  it("loads the page when the messages can't be read", async () => {
    answerSecond(() => {
      throw new RuntimeRequestException(FailureCode.Unavailable, "The runtime is restarting.");
    });
    store.conversationOpening("c2");

    expect(await loader.loadAsync()).toBe(ConversationComponent);
    expect(store.isHistoryLoaded("c2")).toBe(false);
  });
});
