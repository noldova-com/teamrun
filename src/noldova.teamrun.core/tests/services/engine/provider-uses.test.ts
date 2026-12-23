/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type ITurnListener, Resources, SignInCheck, TaskEnd, TaskStart, TurnOutcome, TurnResult, TurnStart, TurnWake } from "@noldova/teamrun.core";
import { AuthStatus, BackgroundTaskStatus, DetailEventPayload, DetailKind, EventName, Harness, MessageIdParams, MessageSendParams, MessageStatus, ObservedSettings, ProviderIdParams, SenderEnvironment, SubAgentStartParams, SubAgentStatus, TeammateCreateParams } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { HeldFlush } from "../../fixtures/held-flush.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

const note = "Fake provider is being updated, so this reply starts when the update is done.";

@TestClass
export class ProviderUsesTests {
  @TestMethod
  public async startsAReplyOnceItsProvidersUpdateIsDoneAndSaysWhyItWaits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const request = await ProviderUsesTests.requestAsync(host);
    const hold = host.registry.uses.hold("fake");

    const sent = await host.engine.sendAsync(request);
    const replyId = Listed.at(sent.replies, 0).id;
    await host.until("the note", async () => (await host.messages.findAsync(replyId))?.details.some(t => t.text === note) === true);
    const early = host.adapter.requests.length;
    hold[Symbol.dispose]();
    await host.engine.waitForIdle();
    await host.until("the use to end", () => !host.registry.uses.isUsed("fake"));

    Assert.areEqual(note, Resources.formatWaitsForUpdate("Fake provider"));
    Assert.areEqual(0, early);
    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(replyId))?.status);
  }

  @TestMethod
  public async sendsToAProviderMarkedSignedOutWhileItIsUpdatedWithoutAskingItsProgram(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const request = await ProviderUsesTests.requestAsync(host);
    const provider = Listed.at(await host.providers.listAsync(), 0);
    const signedIn = host.adapter.signInCheck;
    host.adapter.signInCheck = new SignInCheck(AuthStatus.LoggedOut, null, null, null);
    host.adapter.signedIn = false;
    await host.providers.checkAsync(new ProviderIdParams(provider.id));
    const refused = await Assert.throwsAsync(() => host.engine.sendAsync(request), ServiceException);
    const hold = host.registry.uses.hold("fake");

    const replyId = Listed.at((await host.engine.sendAsync(request)).replies, 0).id;
    await host.until("the note", async () => (await host.messages.findAsync(replyId))?.details.some(t => t.text === note) === true);
    host.adapter.signInCheck = signedIn;
    host.adapter.signedIn = true;
    hold[Symbol.dispose]();
    await host.engine.waitForIdle();

    Assert.areEqual(Resources.formatProviderNotSignedIn("Fake provider"), refused.message);
    Assert.areEqual(MessageStatus.Completed, (await host.messages.findAsync(replyId))?.status);
  }

  @TestMethod
  public async cancelsAReplyThatWaitsForAnUpdate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const request = await ProviderUsesTests.requestAsync(host);
    const hold = host.registry.uses.hold("fake");
    const sent = await host.engine.sendAsync(request);
    const replyId = Listed.at(sent.replies, 0).id;
    await host.until("the note", async () => (await host.messages.findAsync(replyId))?.details.some(t => t.kind === DetailKind.Note) === true);

    await host.engine.cancelAsync(new MessageIdParams(replyId));
    await host.engine.waitForIdle();
    hold[Symbol.dispose]();

    Assert.areEqual(0, host.adapter.requests.length);
    Assert.areEqual(MessageStatus.Cancelled, (await host.messages.findAsync(replyId))?.status);
    Assert.isFalse(host.registry.uses.isUsed("fake"));
  }

  @TestMethod
  public async countsAReplyThatStartsByItselfAsAUseUntilItEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const request = await ProviderUsesTests.requestAsync(host);
    await host.engine.sendAsync(request);
    await host.engine.waitForIdle();
    await host.until("the first use to end", () => !host.registry.uses.isUsed("fake"));

    const wake = await ProviderUsesTests.listenerOf(host).onWakeAsync(new TurnWake("item-1", "npm run dev"));
    Assert.isNotNull(wake);
    await wake.onStartedAsync(new TurnStart("native-1", true, null));
    await host.until("the use of the reply that started by itself", () => host.registry.uses.isUsed("fake"));
    wake.end(new TurnResult(TurnOutcome.Completed, "native-1", new ObservedSettings("fake", "fake-small", null, null), null));
    await host.engine.waitForIdle();
    await host.until("the use to end", () => !host.registry.uses.isUsed("fake"));

    Assert.isFalse(host.registry.uses.isHeld("fake"));
  }

  @TestMethod
  public async holdsBackASubAgentWhileItsProviderIsUpdatedAndCountsItsLaterBackgroundCommand(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const request = await ProviderUsesTests.requestAsync(host);
    const children: ITurnListener[] = [];
    const replies: string[] = [];
    const states: string[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token)) {
        children.push(ProviderUsesTests.listenerOf(host));
        return;
      }
      const hold = host.registry.uses.hold("fake");
      using flush = new HeldFlush(host.messages, t => t.details.some(u => u.text === note));
      const shown = (): number => host.listener.events.filter(t => t.name === EventName.DetailAppended && DetailEventPayload.fromJson(t.payload).detail.text === note).length;
      const started = await host.engine.startSubAgentAsync(new SubAgentStartParams(token, "helper", "Check the tests", "Run the tests."));
      await host.until("the sub-agent's note", async () => (await Promise.all(replies.map(t => host.messages.findAsync(t)))).some(t => t?.details.some(u => u.text === note) === true));
      await flush.reached.promise;
      states.push(String(shown()));
      flush.release();
      await host.until("the note in the windows", () => shown() === 1);
      states.push(`${host.adapter.requests.length} ${started.status}`);
      hold[Symbol.dispose]();
      await host.adapter.requested(2);
    };

    replies.push(Listed.at((await host.engine.sendAsync(request)).replies, 0).id);
    await host.engine.waitForIdle();
    await host.until("the uses to end", () => !host.registry.uses.isUsed("fake"));
    const listener = Listed.at(children, 0);
    await listener.onTaskStartedAsync(new TaskStart("late", "npm run dev", () => Promise.resolve()));
    states.push(String(host.registry.uses.isUsed("fake")));
    await listener.onTaskEndedAsync(new TaskEnd("late", BackgroundTaskStatus.Completed, 0));
    await host.until("the late use to end", () => !host.registry.uses.isUsed("fake"));

    Assert.areEqual(`0,1 ${SubAgentStatus.Running},true`, states.join(","));
  }

  private static async requestAsync(host: CoreHost): Promise<MessageSendParams> {
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    return new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]);
  }

  private static listenerOf(host: CoreHost): ITurnListener {
    const listener = host.adapter.lastListener;
    if (Object.isNull(listener))
      throw new Error("No turn started.");
    return listener;
  }
}
