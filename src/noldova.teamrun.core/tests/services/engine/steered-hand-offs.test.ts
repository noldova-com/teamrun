/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources } from "@noldova/teamrun.core";
import { ErrorCode, MessageDelivery, MessageStatus, SteerHold, UrgentDelivery } from "@noldova/teamrun.protocol";

import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CommitGap } from "../../fixtures/commit-gap.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FailedCommit } from "../../fixtures/failed-commit.fixture.js";
import { HandOffGap } from "../../fixtures/hand-off-gap.fixture.js";
import { SteeredChat } from "../../fixtures/steered-chat.fixture.js";

@TestClass
export class SteeredHandOffsTests {
  private static readonly HAND_OFF_WORDS: readonly string[] = ["please check it.", "\"mentions\":["];

  @TestMethod
  public async refusesAMessageAHandOffHasJoinedSoThatItsReplyAnswersBoth(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredChat.createAsync(host);
    host.adapter.turnTexts = [[], ["@Ada please check it."]];
    const [releaseBob, release] = [chat.hold("b"), chat.hold("p")];
    await chat.startOutsiderAsync();
    await chat.sendFromOtherAsync("b", chat.bob);
    await chat.startedAsync("b");
    await chat.sendFromOtherAsync("s");
    await chat.writeAsync("p");
    releaseBob();
    await chat.startedAsync("p");
    host.adapter.lastListener?.onSteerable?.(null, SteerHold.Tool);

    const refused = await SteeredChat.steerAsync(host, chat, "s");
    release();
    const order = await chat.endsAsync(3);

    Assert.areEqual("b,p,s", order);
    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.steerJoinedByHandOff}`, SteeredChat.failureOf(refused));
    Assert.isTrue(chat.requestOf("s").prompt.includes("please check it."), chat.requestOf("s").prompt);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async givesAMessageOnItsWayIntoTheReplyBeforeAHandOffThatComesLaterAndGetsItsOwnReply(isUrgent: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredChat.createAsync(host);
    const steers: string[] = [];
    const releaseBob = chat.hold("b");
    host.adapter.turnTexts = [[], [], ["@Ada please check it."]];
    await chat.startOutsiderAsync();
    const reply = await SteeredChat.startAskingAsync(host, chat);
    const listener = host.adapter.lastListener;
    listener?.onSteerable?.(null, SteerHold.Question);
    await chat.writeAsync("b", MessageDelivery.Queue, [chat.bob]);
    await chat.startedAsync("b");
    if (isUrgent)
      await chat.sendUrgentAsync("s");
    else {
      await chat.sendFromOtherAsync("s");
      await SteeredChat.steerAsync(host, chat, "s");
    }
    await chat.sendUrgentAsync("t");
    const offered = await SteeredChat.offeredAsync(host, chat);
    const steered = (await chat.replyToAsync("s")).id;
    releaseBob();
    await host.until("the end of Bob's reply", async () => (await chat.replyToAsync("b")).status === MessageStatus.Completed);

    listener?.onSteerable?.(t => {
      steers.push(t.text.slice(-1));
      return Promise.resolve(true);
    });
    await host.until("both", async () => (await chat.replyToAsync("t")).status === MessageStatus.Completed);
    await SteeredChat.allowAsync(host, reply);
    await chat.endsAsync(3);

    Assert.areEqual("s,t", steers.join());
    Assert.areEqual(isUrgent ? String.empty : steered, offered);
    Assert.areEqual(Resources.urgentReadNote, (await chat.replyToAsync("s")).details.at(-1)?.text);
    Assert.areEqual(3, chat.order().length);
    Assert.isTrue(host.adapter.requests.at(-1)?.prompt.includes("please check it.") === true, host.adapter.requests.at(-1)?.prompt);
  }

  @TestMethod
  public async refusesAMessageAHandOffIsAboutToJoin(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredChat.createAsync(host);
    const refusals: string[] = [];
    host.adapter.turnTexts = [[], [], ["@Ada please check it."]];
    const releaseBob = chat.hold("b");
    await chat.startOutsiderAsync();
    const reply = await SteeredChat.startAskingAsync(host, chat);
    host.adapter.lastListener?.onSteerable?.(null, SteerHold.Question);
    await chat.writeAsync("b", MessageDelivery.Queue, [chat.bob]);
    await chat.startedAsync("b");
    await chat.sendFromOtherAsync("s");
    using gap = new CommitGap(host.context.database.connection, "UPDATE messages", async () => {
      refusals.push(SteeredChat.failureOf(await SteeredChat.steerAsync(host, chat, "s")));
    }, SteeredHandOffsTests.HAND_OFF_WORDS);
    releaseBob();
    await host.until("the press", () => refusals.length > 0);
    await SteeredChat.allowAsync(host, reply);
    const order = await chat.endsAsync(3);

    Assert.isTrue(gap.isHeld);
    Assert.areEqual("a,b,s", order);
    Assert.areEqual(`${ErrorCode.Conflict} ${Resources.steerJoinedByHandOff}`, refusals.join());
    Assert.isTrue(chat.requestOf("s").prompt.includes("please check it."), chat.requestOf("s").prompt);
  }

  @TestMethod
  public async givesAHandOffItsOwnReplyWhileTheMessageIsBeingSteered(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredChat.createAsync(host);
    const steers: string[] = [];
    host.adapter.turnTexts = [[], [], ["@Ada please check it."]];
    const releaseBob = chat.hold("b");
    await chat.startOutsiderAsync();
    const reply = await SteeredChat.startAskingAsync(host, chat);
    const listener = host.adapter.lastListener;
    listener?.onSteerable?.(null, SteerHold.Question);
    await chat.writeAsync("b", MessageDelivery.Queue, [chat.bob]);
    await chat.startedAsync("b");
    const sent = await chat.sendFromOtherAsync("s");
    using gap = new CommitGap(host.context.database.connection, "UPDATE messages", async () => {
      releaseBob();
      await host.until("Bob's hand-off", async () => (await chat.replyToAsync("b")).mentions.length > 0);
    }, [sent.sent.id, "\"steered\":true"]);
    await SteeredChat.steerAsync(host, chat, "s");
    const waiting = (await chat.messagesAsync()).filter(t => t.teammateId === chat.ada.id && t.status === MessageStatus.Pending).length;
    listener?.onSteerable?.(t => {
      steers.push(t.text.slice(-1));
      return Promise.resolve(true);
    });
    await SteeredChat.allowAsync(host, reply);
    await chat.endsAsync(3);

    Assert.isTrue(gap.isHeld);
    Assert.areEqual(2, waiting);
    Assert.areEqual("s", steers.join());
    Assert.isTrue(host.adapter.requests.at(-1)?.prompt.includes("please check it.") === true, host.adapter.requests.at(-1)?.prompt);
  }

  @TestMethod
  public async givesAHandOffItsOwnReplyBetweenTheProvidersAnswerAndTheSaveOfASteeredMessage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredChat.createAsync(host);
    const answer = Promise.withResolvers<boolean>();
    const steers: string[] = [];
    host.adapter.turnTexts = [[], [], ["@Ada please check it."]];
    const releaseBob = chat.hold("b");
    await chat.startOutsiderAsync();
    const reply = await SteeredChat.startAskingAsync(host, chat);
    const listener = host.adapter.lastListener;
    listener?.onSteerable?.(null, SteerHold.Question);
    await chat.writeAsync("b", MessageDelivery.Queue, [chat.bob]);
    await chat.startedAsync("b");
    await chat.sendFromOtherAsync("s");
    await SteeredChat.steerAsync(host, chat, "s");
    listener?.onSteerable?.(async t => {
      steers.push(t.text.slice(-1));
      ChangeSignal.notify();
      return await answer.promise;
    });
    await host.until("the steer", () => steers.length > 0);
    using gap = new HandOffGap(host.context.database.connection, host.messages, () => {
      answer.resolve(true);
      ChangeSignal.notify();
    });
    releaseBob();
    await host.until("Bob's hand-off", () => gap.isHeld);
    await host.until("the end of Bob's reply", async () => (await chat.replyToAsync("b")).mentions.length > 0);
    const replies = (await chat.messagesAsync()).filter(t => t.teammateId === chat.ada.id).length;
    await SteeredChat.allowAsync(host, reply);

    Assert.areEqual(3, replies);
    await chat.endsAsync(3);
    Assert.areEqual("s", steers.join());
    Assert.areEqual(Resources.urgentReadNote, (await chat.replyToAsync("s")).details.at(-1)?.text);
    Assert.isTrue(host.adapter.requests.at(-1)?.prompt.includes("please check it.") === true, host.adapter.requests.at(-1)?.prompt);
  }

  @TestMethod
  public async steersAMessageOnceTheSaveOfAHandOffToItFailed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredChat.createAsync(host);
    host.adapter.turnTexts = [[], [], ["@Ada please check it."]];
    const releaseBob = chat.hold("b");
    await chat.startOutsiderAsync();
    const reply = await SteeredChat.startAskingAsync(host, chat);
    const listener = host.adapter.lastListener;
    listener?.onSteerable?.(null, SteerHold.Question);
    await chat.writeAsync("b", MessageDelivery.Queue, [chat.bob]);
    await chat.startedAsync("b");
    await chat.sendFromOtherAsync("s");
    using failed = new FailedCommit("UPDATE messages", () => ChangeSignal.notify(), SteeredHandOffsTests.HAND_OFF_WORDS);
    releaseBob();
    await host.until("the failed save", () => failed.isHit);
    await chat.goOnAsync();

    const steered = await SteeredChat.steerAsync(host, chat, "s");
    listener?.onSteerable?.(() => Promise.resolve(true));
    await SteeredChat.allowAsync(host, reply);
    const ended = await chat.endsAsync(2).then(() => null, (error: unknown) => error);

    Assert.areEqual("undefined undefined", SteeredChat.failureOf(steered));
    Assert.areEqual(FailedCommit.MESSAGE, ended instanceof Error ? ended.message : String(ended));
    Assert.areEqual(Resources.urgentReadNote, (await chat.replyToAsync("s")).details.at(-1)?.text);
  }

  @TestMethod
  public async joinsAHandOffToAMessageWhoseSteerCouldNotBeSaved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredChat.createAsync(host);
    host.adapter.turnTexts = [[], [], ["@Ada please check it."]];
    const releaseBob = chat.hold("b");
    await chat.startOutsiderAsync();
    const reply = await SteeredChat.startAskingAsync(host, chat);
    host.adapter.lastListener?.onSteerable?.(null, SteerHold.Question);
    await chat.writeAsync("b", MessageDelivery.Queue, [chat.bob]);
    await chat.startedAsync("b");
    const sent = await chat.sendFromOtherAsync("s");
    using failed = new FailedCommit("UPDATE messages", () => ChangeSignal.notify(), [sent.sent.id, "\"steered\":true"]);
    const steered = await SteeredChat.steerAsync(host, chat, "s");
    releaseBob();
    await host.until("the end of Bob's reply", async () => (await chat.replyToAsync("b")).mentions.length > 0);
    await SteeredChat.allowAsync(host, reply);

    Assert.areEqual("a,b,s", await chat.endsAsync(3));
    Assert.isTrue(failed.isHit);
    Assert.areNotEqual("undefined undefined", SteeredChat.failureOf(steered));
    Assert.isTrue(chat.requestOf("s").prompt.includes("please check it."), chat.requestOf("s").prompt);
  }

  @TestMethod
  public async joinsAHandOffToAnUrgentMessageThatCantGoIntoAReply(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await SteeredChat.createAsync(host);
    host.adapter.turnTexts = [[], [], ["@Ada please check it."]];
    const releaseBob = chat.hold("b");
    await chat.startOutsiderAsync();
    const reply = await SteeredChat.startAskingAsync(host, chat);
    host.adapter.lastListener?.onSteerable?.(null, SteerHold.Question);
    await chat.writeAsync("b", MessageDelivery.Queue, [chat.bob]);
    await chat.startedAsync("b");
    const sent = await chat.sendUrgentAsync("s", [chat.ada, chat.bob]);
    releaseBob();
    await host.until("the end of Bob's reply", async () => (await chat.replyToAsync("b")).mentions.length > 0);
    await SteeredChat.allowAsync(host, reply);
    await chat.endsAsync(4);

    Assert.areEqual(UrgentDelivery.SeveralTeammates, sent.urgentDelivery);
    Assert.areEqual("a,b,s,s", chat.order().toSorted().join());
  }
}
