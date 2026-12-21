/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources } from "@noldova/teamrun.core";
import {
  type Chat, ChatIdParams, ChatResponder, ChatResponderParams, DefaultTeammate, DefaultTeammateSetParams, ErrorCode, EventName, Harness, type Message,
  MessageAuthor, MessageDelivery, MessageListParams, MessageSendParams, MethodName, PersonFlag, PersonFlagAddParams, PersonFlagIdParams, PersonFlagList,
  PersonFlagRemoveParams, ProviderIdParams, Request, RequestedSettings, type Response, SenderEnvironment, type Teammate, TeammateCreateParams,
  TeammateIdParams, WaitingMessage, WaitingMessageAddParams, WaitingMessageEditParams, WaitingMessageIdParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class PersonFlagsServiceTests {
  @TestMethod
  public async raisesAFlagFromARunningTurnGivesItToTheNextMessageOfThePersonAndEndsItOnceDone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const bob = await PersonFlagsServiceTests.teammateAsync(host, "Bob");
    const raised: PersonFlag[] = [];
    const tokens: string[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token) || tokens.length > 0)
        return;
      tokens.push(token);
      raised.push(PersonFlag.fromJson((await PersonFlagsServiceTests.dispatchAsync(host, MethodName.PersonFlagAdd,
        new PersonFlagAddParams(token, "Which name do you prefer?", "The first").toJson())).payload));
    };

    await PersonFlagsServiceTests.askAsync(host, chat, "@Bob name it", bob);
    await PersonFlagsServiceTests.askAsync(host, chat, "@Bob take the first", bob);
    const listed = PersonFlagList.fromJson((await PersonFlagsServiceTests.dispatchAsync(host, MethodName.PersonFlagList, null)).payload).flags;
    const flag = Listed.at(raised, 0);
    const done = await PersonFlagsServiceTests.dispatchAsync(host, MethodName.PersonFlagDone, new PersonFlagIdParams(flag.id).toJson());
    const again = await PersonFlagsServiceTests.dispatchAsync(host, MethodName.PersonFlagDone, new PersonFlagIdParams(flag.id).toJson());
    await PersonFlagsServiceTests.askAsync(host, chat, "@Bob go on", bob);
    const ended = await PersonFlagsServiceTests.dispatchAsync(host, MethodName.PersonFlagAdd,
      new PersonFlagAddParams(Listed.at(tokens, 0), "Too late").toJson());

    Assert.areEqual(`${chat.id} ${bob.id} ${await PersonFlagsServiceTests.replyIdOfAsync(host, chat, 0)} Which name do you prefer?`,
      `${flag.chatId} ${flag.teammateId} ${flag.messageId} ${flag.line}`);
    Assert.areEqual(JSON.stringify([flag.toJson()]), JSON.stringify(listed.map(t => t.toJson())));
    Assert.areEqual("The first", flag.suggestedAnswer);
    const prompts = host.adapter.requests.map(t => t.prompt);
    Assert.isFalse(Listed.at(prompts, 0).includes("Your open flags"));
    Assert.isTrue(Listed.at(prompts, 1).endsWith(`take the first\n\n${Resources.formatOpenPersonFlags([flag])}`), prompts[1]);
    Assert.isTrue(Listed.at(prompts, 1).includes(`- ${flag.id}: Which name do you prefer?`));
    Assert.isFalse(Listed.at(prompts, 2).includes("Your open flags"));
    Assert.areEqual(`${ErrorCode.Unauthorized}`, ended.info?.name);
    Assert.isNull(done.payload);
    Assert.isNull(again.info);
    Assert.areEqual(2, host.listener.names().filter(t => t === EventName.PersonFlagsChanged).length);
  }

  @TestMethod
  public async keepsFiveOpenFlagsOfATeammateAndLetsItRemoveOnlyItsOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [chat, other] = [await host.createChatAsync(), await host.createChatAsync()];
    const bob = await PersonFlagsServiceTests.teammateAsync(host, "Bob");
    const alice = await PersonFlagsServiceTests.teammateAsync(host, "Alice");
    await PersonFlagsServiceTests.askAsync(host, chat, "@Bob look", bob);
    await PersonFlagsServiceTests.askAsync(host, other, "@Bob look", bob);
    await PersonFlagsServiceTests.askAsync(host, other, "@Alice look", alice);
    const [mine, elsewhere, hers] = [await PersonFlagsServiceTests.replyAsync(host, chat, 0), await PersonFlagsServiceTests.replyAsync(host, other, 0),
      await PersonFlagsServiceTests.replyAsync(host, other, 1)];
    const first = await host.personFlags.addAsync(elsewhere, "Flag 1");
    for (const index of [2, 3, 4, 5])
      await host.personFlags.addAsync(mine, `Flag ${index}`);

    const sixth = await PersonFlagsServiceTests.failureAsync(() => host.personFlags.addAsync(mine, "Flag 6"));
    const foreign = await PersonFlagsServiceTests.failureAsync(() => host.personFlags.removeAsync(hers, first.id));
    await host.personFlags.removeAsync(mine, first.id);
    const sixthAgain = await host.personFlags.addAsync(mine, "Flag 6");
    const own = await host.personFlags.addAsync(hers, "Hers");

    Assert.isTrue(sixth.startsWith("You already have 5 open flags for the person, the most a teammate can have. Remove one that no longer matters first:\n- "), sixth);
    Assert.isTrue(sixth.includes(`- ${first.id}: Flag 1\n`), sixth);
    Assert.areEqual(`You have no open flag "${first.id}"; it may already be done.`, foreign);
    Assert.areEqual("Flag 2,Flag 3,Flag 4,Flag 5,Flag 6,Hers", (await host.personFlags.listAsync()).map(t => t.line).join(","));
    Assert.areEqual("Flag 2,Flag 3,Flag 4,Flag 5,Flag 6", (await host.context.personFlags.listOfAsync(chat.id, bob.id)).map(t => t.line).join(","));
    Assert.areNotEqual(own.id, sixthAgain.id);
  }

  @TestMethod
  public async keepsTheDefaultTeammatesFlagsApartByChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [chat, other] = [await host.createChatAsync(), await host.createChatAsync()];
    await PersonFlagsServiceTests.askDefaultAsync(host, chat, "Look");
    await PersonFlagsServiceTests.askDefaultAsync(host, other, "Look");
    const reply = await PersonFlagsServiceTests.replyAsync(host, chat, 0);
    const flag = await host.personFlags.addAsync(reply, "Which one?");

    const refused = await PersonFlagsServiceTests.failureAsync(async () => host.personFlags.removeAsync(await PersonFlagsServiceTests.replyAsync(host, other, 0), flag.id));
    await PersonFlagsServiceTests.askDefaultAsync(host, chat, "The first");
    await PersonFlagsServiceTests.askDefaultAsync(host, other, "Go on");
    await PersonFlagsServiceTests.askDefaultAsync(host, chat, "/compact-notes");

    const prompts = host.adapter.requests.map(t => t.prompt);
    Assert.isNull(flag.teammateId);
    Assert.areEqual(Resources.formatPersonFlagNotFound(flag.id), refused);
    Assert.areEqual(`The first\n\n${Resources.formatOpenPersonFlags([flag])}`, prompts[2]);
    Assert.areEqual("Go on", prompts[3]);
    Assert.areEqual("/compact-notes", prompts[4]);
  }

  @TestMethod
  public async forgetsTheFlagsOfARemovedReplyADeletedChatAndADeletedTeammate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [chat, other, deleted] = [await host.createChatAsync(), await host.createChatAsync(), await host.createChatAsync()];
    const bob = await PersonFlagsServiceTests.teammateAsync(host, "Bob");
    await PersonFlagsServiceTests.askDefaultAsync(host, chat, "First");
    await PersonFlagsServiceTests.askDefaultAsync(host, chat, "Second");
    await PersonFlagsServiceTests.askAsync(host, other, "@Bob look", bob);
    await PersonFlagsServiceTests.askDefaultAsync(host, deleted, "Look");
    await host.personFlags.addAsync(await PersonFlagsServiceTests.replyAsync(host, chat, 0), "Kept");
    await host.personFlags.addAsync(await PersonFlagsServiceTests.replyAsync(host, chat, 1), "Rewound");
    await host.personFlags.addAsync(await PersonFlagsServiceTests.replyAsync(host, other, 0), "Bob's");
    await host.personFlags.addAsync(await PersonFlagsServiceTests.replyAsync(host, deleted, 0), "Deleted");

    await host.chats.removeFromAsync(chat.id, 2);
    await host.chats.deleteAsync(new ChatIdParams(deleted.id));
    await host.teammates.deleteAsync(new TeammateIdParams(bob.id));

    Assert.areEqual("Kept", (await host.personFlags.listAsync()).map(t => t.line).join(","));
  }

  @TestMethod
  public async givesTheOpenFlagsWithAMessageSteeredIntoTheRunningTurnAndNotWithACommand(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const bob = await PersonFlagsServiceTests.teammateAsync(host, "Bob");
    const held = Promise.withResolvers<void>();
    const steers: string[] = [];
    host.adapter.holdTurn = () => {
      host.adapter.lastListener?.onSteerable?.(t => {
        steers.push(t.text);
        return Promise.resolve(true);
      });
      return held.promise;
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob look", null, null, [], [bob.id]));
    await host.until("the dispatched reply", () => host.adapter.requests.length === 1, host.runs());
    const flag = await host.personFlags.addAsync(await PersonFlagsServiceTests.replyAsync(host, chat, 0), "Which name?");
    for (const text of ["The first", "/clear-notes"]) {
      const count = steers.length;
      await host.engine.addWaitingAsync(new WaitingMessageAddParams(new MessageSendParams(chat.id, text, null, null, [], [], bob.id), MessageDelivery.Steer));
      await host.until("the steer", () => steers.length === count + 1, host.runs());
    }
    held.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([`The first\n\n${Resources.formatOpenPersonFlags([flag])}`, "/clear-notes"]), JSON.stringify(steers));
  }

  @TestMethod
  public async endsTheFlagsAMessageAnswersOnceItGoesToTheTeammateAndNotWhileItWaitsOrWhenItsRemoved(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const bob = await PersonFlagsServiceTests.teammateAsync(host, "Bob");
    const held = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => host.adapter.requests.length === 1 ? held.promise : Promise.resolve();
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob look", null, null, [], [bob.id]));
    await host.adapter.requested(1);
    const reply = await PersonFlagsServiceTests.replyAsync(host, chat, 0);
    const [name, price, kept] = [await host.personFlags.addAsync(reply, "Which name?"), await host.personFlags.addAsync(reply, "Which price?"),
      await host.personFlags.addAsync(reply, "Read this.")];
    const answer = (text: string, flag: PersonFlag): WaitingMessageAddParams => new WaitingMessageAddParams(
      PersonFlagsServiceTests.answerOf(chat, bob, text, flag), MessageDelivery.Queue);

    const removed = await host.engine.addWaitingAsync(answer("Neither", name));
    const waiting = await PersonFlagsServiceTests.linesAsync(host);
    await host.engine.removeWaitingAsync(new WaitingMessageIdParams(removed.id));
    const afterRemoval = await PersonFlagsServiceTests.linesAsync(host);
    await host.engine.addWaitingAsync(answer("The first", name));
    const edited = await host.engine.addWaitingAsync(answer("Neither", name));
    await host.engine.editWaitingAsync(new WaitingMessageEditParams(edited.id, PersonFlagsServiceTests.answerOf(chat, bob, "Ten", price)));
    const beforeTheEnd = await PersonFlagsServiceTests.linesAsync(host);
    held.resolve();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    const all = "Which name?,Which price?,Read this.";
    Assert.areEqual([all, all, all].join("|"), [waiting, afterRemoval, beforeTheEnd].join("|"));
    Assert.areEqual(kept.line, await PersonFlagsServiceTests.linesAsync(host));
    const prompts = host.adapter.requests.map(t => t.prompt);
    Assert.isTrue(Listed.at(prompts, 1).endsWith(`The first\n\n${Resources.formatOpenPersonFlags([price, kept])}`), prompts[1]);
    Assert.isTrue(Listed.at(prompts, 2).endsWith(`Ten\n\n${Resources.formatOpenPersonFlags([kept])}`), prompts[2]);
    Assert.areEqual(5, host.listener.names().filter(t => t === EventName.PersonFlagsChanged).length);
  }

  @TestMethod
  public async endsTheAnsweredFlagsOfASteeredMessageOnceTheTurnTakesItAndOfOneSentAtOnceInItsOwnChatAlone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [chat, other] = [await host.createChatAsync(), await host.createChatAsync()];
    const bob = await PersonFlagsServiceTests.teammateAsync(host, "Bob");
    await PersonFlagsServiceTests.askAsync(host, other, "@Bob look", bob);
    const elsewhere = await host.personFlags.addAsync(await PersonFlagsServiceTests.replyAsync(host, other, 0), "Elsewhere");
    const held = Promise.withResolvers<void>();
    const steers: string[] = [];
    const openAtSteer: string[] = [];
    host.adapter.holdTurn = () => {
      if (host.adapter.requests.length !== 2)
        return Promise.resolve();
      host.adapter.lastListener?.onSteerable?.(async t => {
        openAtSteer.push(await PersonFlagsServiceTests.linesAsync(host));
        steers.push(t.text);
        return steers.length === 1;
      });
      return held.promise;
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob look", null, null, [], [bob.id]));
    await host.adapter.requested(2);
    const reply = await PersonFlagsServiceTests.replyAsync(host, chat, 0);
    const [name, price] = [await host.personFlags.addAsync(reply, "Which name?"), await host.personFlags.addAsync(reply, "Which price?")];

    await host.engine.addWaitingAsync(new WaitingMessageAddParams(PersonFlagsServiceTests.answerOf(chat, bob, "The first", name), MessageDelivery.Steer));
    await host.until("the ended flag", async () => await PersonFlagsServiceTests.linesAsync(host) === "Elsewhere,Which price?", host.runs());
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(PersonFlagsServiceTests.answerOf(chat, bob, "Ten", price), MessageDelivery.Steer));
    await host.until("the refused steer", async () => (await host.engine.listWaitingAsync(new ChatIdParams(chat.id)))
      .messages[0]?.delivery === MessageDelivery.Queue, host.runs());
    const refused = await PersonFlagsServiceTests.linesAsync(host);
    held.resolve();
    await host.adapter.requested(3);
    await host.engine.waitForIdle();
    const delivered = await PersonFlagsServiceTests.linesAsync(host);
    await host.engine.sendAsync(PersonFlagsServiceTests.answerOf(chat, bob, "Not here", elsewhere));
    await host.engine.waitForIdle();
    const foreign = await PersonFlagsServiceTests.linesAsync(host);
    await host.engine.sendAsync(PersonFlagsServiceTests.answerOf(other, bob, "Here", elsewhere));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([`The first\n\n${Resources.formatOpenPersonFlags([price])}`, "Ten"]), JSON.stringify(steers));
    Assert.areEqual("Elsewhere,Which name?,Which price?|Elsewhere,Which price?", openAtSteer.join("|"));
    Assert.areEqual("Elsewhere,Which price?|Elsewhere|Elsewhere|", [refused, delivered, foreign, await PersonFlagsServiceTests.linesAsync(host)].join("|"));
  }

  @TestMethod
  public async givesAnAnswerToTheTeammatesThatRaisedItsFlagsNamedOrNotSentQueuedOrSteeredAndEndsThoseFlagsAlone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const [alice, bob, carol] = [await PersonFlagsServiceTests.teammateAsync(host, "Alice"), await PersonFlagsServiceTests.teammateAsync(host, "Bob"),
      await PersonFlagsServiceTests.teammateAsync(host, "Carol")];
    await PersonFlagsServiceTests.askAsync(host, chat, "@Alice look", alice);
    await PersonFlagsServiceTests.askAsync(host, chat, "@Bob look", bob);
    await PersonFlagsServiceTests.askAsync(host, chat, "@Carol look", carol);
    const [fromAlice, fromBob] = [await PersonFlagsServiceTests.replyAsync(host, chat, 0), await PersonFlagsServiceTests.replyAsync(host, chat, 1)];
    const [a1, b1, a2, b2, a3, b3] = [await host.personFlags.addAsync(fromAlice, "A1"), await host.personFlags.addAsync(fromBob, "B1"),
      await host.personFlags.addAsync(fromAlice, "A2"), await host.personFlags.addAsync(fromBob, "B2"), await host.personFlags.addAsync(fromAlice, "A3"),
      await host.personFlags.addAsync(fromBob, "B3")];
    const held = Promise.withResolvers<void>();
    const steers: string[] = [];
    host.adapter.holdTurn = () => {
      if (host.adapter.requests.length !== 8)
        return Promise.resolve();
      host.adapter.lastListener?.onSteerable?.(t => {
        steers.push(t.text.split("\n")[0] ?? String.empty);
        return Promise.resolve(true);
      });
      return held.promise;
    };
    const open: string[] = [];

    for (const answer of [PersonFlagsServiceTests.answerOf(chat, carol, "Yes", a1, b1),
      new MessageSendParams(chat.id, "@Carol yes", null, null, [], [carol.id], null, null, false, [a2.id])]) {
      await host.engine.sendAsync(answer);
      await host.engine.waitForIdle();
      open.push(await PersonFlagsServiceTests.linesAsync(host));
    }
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob work", null, null, [], [bob.id]));
    await host.adapter.requested(8);
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(PersonFlagsServiceTests.answerOf(chat, bob, "Both", a3, b2), MessageDelivery.Steer));
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(PersonFlagsServiceTests.answerOf(chat, bob, "Bob's", b3), MessageDelivery.Steer));
    await host.until("the steered answer", async () => await PersonFlagsServiceTests.linesAsync(host) === "B2,A3", host.runs());
    held.resolve();
    await host.adapter.requested(10);
    await host.engine.waitForIdle();

    Assert.areEqual("A2,B2,A3,B3|B2,A3,B3|", [...open, await PersonFlagsServiceTests.linesAsync(host)].join("|"));
    Assert.areEqual("Bob's", steers.join("|"));
    Assert.areEqual("Alice|Bob|Carol|Alice,Bob|Carol,Alice|Bob|Bob,Alice", (await PersonFlagsServiceTests.repliersAsync(host, chat, alice, bob, carol)));
  }

  @TestMethod
  public async givesAnAnswerToTheDefaultTeammatesFlagToThatTeammateWhoeverAnswersTheChatAndToTheNamedOnesToo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await PersonFlagsServiceTests.teammateAsync(host, "Alice");
    const providerId = (await host.providerOfAsync()).id;
    await PersonFlagsServiceTests.askDefaultAsync(host, chat, "Look");
    await PersonFlagsServiceTests.chooseDefaultAsync(host, chat, "default", providerId);
    await PersonFlagsServiceTests.askAsync(host, chat, "@Alice look", alice);
    const reply = await PersonFlagsServiceTests.replyAsync(host, chat, 0);
    const [first, second, third] = [await host.personFlags.addAsync(reply, "First"), await host.personFlags.addAsync(reply, "Second"),
      await host.personFlags.addAsync(reply, "Third")];
    const open: string[] = [];
    const requested = new RequestedSettings("fake", null, null);

    for (const answer of [new MessageSendParams(chat.id, "Yes", requested, providerId, [], [], alice.id, null, false, [first.id]),
      new MessageSendParams(chat.id, "@Alice yes", requested, providerId, [], [alice.id], alice.id, null, false, [second.id]),
      PersonFlagsServiceTests.answerOf(chat, alice, "Yes", third)]) {
      await host.engine.sendAsync(answer);
      await host.engine.waitForIdle();
      open.push(await PersonFlagsServiceTests.linesAsync(host));
    }

    Assert.areEqual("default|Alice|default|Alice,default|default", await PersonFlagsServiceTests.repliersAsync(host, chat, alice));
    Assert.areEqual("Second,Third|Third|", open.join("|"));
  }

  @TestMethod
  public async givesTheWindowsAnswerToTheDefaultTeammatesFlagWhichHasNoSettingsToThatTeammateAndTheNamedOneSentQueuedOrEdited(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const [alice, bob] = [await PersonFlagsServiceTests.teammateAsync(host, "Alice"), await PersonFlagsServiceTests.teammateAsync(host, "Bob")];
    const providerId = (await host.providerOfAsync()).id;
    const small = new RequestedSettings("fake", "fake-small", null);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "Look", small, providerId));
    await host.engine.waitForIdle();
    await PersonFlagsServiceTests.askAsync(host, chat, "@Alice look", alice);
    for (const responder of [new ChatResponder(null, small, providerId), new ChatResponder(alice.id)])
      await host.chats.setResponderAsync(new ChatResponderParams(chat.id, responder, true));
    const reply = await PersonFlagsServiceTests.replyAsync(host, chat, 0);
    const payloadOf = (flag: PersonFlag): JsonObject => ({
      chatId: chat.id, text: `> ${flag.line}\n\n@Bob can do it.`, requested: null, providerId: null, mentionedTeammateIds: [bob.id],
      responderTeammateId: alice.id, answeredFlagIds: [flag.id]
    });
    const [sent, queued, chosen] = [await host.personFlags.addAsync(reply, "Sent"), await host.personFlags.addAsync(reply, "Queued"),
      await host.personFlags.addAsync(reply, "Chosen")];
    const open: string[] = [];
    const held = Promise.withResolvers<void>();
    host.adapter.holdTurn = request => request.prompt.includes("@Alice work") ? held.promise : Promise.resolve();

    const answers = [await PersonFlagsServiceTests.dispatchAsync(host, MethodName.MessageSend, payloadOf(sent))];
    await host.engine.waitForIdle();
    open.push(await PersonFlagsServiceTests.linesAsync(host));
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice work", null, null, [], [alice.id]));
    const added = await PersonFlagsServiceTests.dispatchAsync(host, MethodName.WaitingMessageAdd, { message: payloadOf(queued), delivery: MessageDelivery.Queue });
    answers.push(added, await PersonFlagsServiceTests.dispatchAsync(host, MethodName.WaitingMessageEdit,
      { id: WaitingMessage.fromJson(added.payload).id, message: payloadOf(queued) }));
    held.resolve();
    await host.adapter.requested(7);
    await host.engine.waitForIdle();
    open.push(await PersonFlagsServiceTests.linesAsync(host));
    const large = new ChatResponder(null, new RequestedSettings("fake", "fake-large", null), providerId);
    await host.chats.setResponderAsync(new ChatResponderParams(chat.id, large, true));
    answers.push(await PersonFlagsServiceTests.dispatchAsync(host, MethodName.MessageSend, payloadOf(chosen)));
    await host.engine.waitForIdle();
    open.push(await PersonFlagsServiceTests.linesAsync(host));

    Assert.areEqual(String.empty, answers.map(t => t.info?.message ?? String.empty).join(String.empty));
    Assert.areEqual("default|Alice|Bob,default|Alice|Bob,default|Bob,default", await PersonFlagsServiceTests.repliersAsync(host, chat, alice, bob));
    Assert.areEqual("Queued,Chosen|Chosen|", open.join("|"));
    Assert.areEqual("fake-small,fake-small,fake-small,fake-large", (await host.messages.listAsync(new MessageListParams(chat.id, null)))
      .filter(t => t.author === MessageAuthor.Provider && Object.isNull(t.teammateId)).map(t => t.provenance?.requested.model).join());
  }

  @TestMethod
  public async keepsADefaultTeammatesFlagOpenWhenTheChatHasNoSettingsForItAndTheChatsTeammateAnswers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await PersonFlagsServiceTests.teammateAsync(host, "Alice");
    await PersonFlagsServiceTests.askDefaultAsync(host, chat, "Look");
    await PersonFlagsServiceTests.askAsync(host, chat, "@Alice look", alice);
    const flag = await host.personFlags.addAsync(await PersonFlagsServiceTests.replyAsync(host, chat, 0), "Unanswered");

    await host.engine.sendAsync(PersonFlagsServiceTests.answerOf(chat, alice, "Yes", flag));
    await host.engine.waitForIdle();

    Assert.areEqual("default|Alice|Alice", await PersonFlagsServiceTests.repliersAsync(host, chat, alice));
    Assert.areEqual("Unanswered", await PersonFlagsServiceTests.linesAsync(host));
  }

  @TestMethod
  public async keepsAnAnswerOutOfTheRunningTurnOfATeammateWhenAnotherOneRaisedTheFlag(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const [alice, bob] = [await PersonFlagsServiceTests.teammateAsync(host, "Alice"), await PersonFlagsServiceTests.teammateAsync(host, "Bob")];
    const providerId = (await host.providerOfAsync()).id;
    await PersonFlagsServiceTests.askDefaultAsync(host, chat, "Look");
    await PersonFlagsServiceTests.askAsync(host, chat, "@Bob look", bob);
    const [mine, his] = [await host.personFlags.addAsync(await PersonFlagsServiceTests.replyAsync(host, chat, 0), "Default's"),
      await host.personFlags.addAsync(await PersonFlagsServiceTests.replyAsync(host, chat, 1), "Bob's")];
    const held = Promise.withResolvers<void>();
    const steers: string[] = [];
    host.adapter.holdTurn = () => {
      if (host.adapter.requests.length !== 3)
        return Promise.resolve();
      host.adapter.lastListener?.onSteerable?.(t => {
        steers.push(t.text);
        return Promise.resolve(true);
      });
      return held.promise;
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice work", null, null, [], [alice.id]));
    await host.adapter.requested(3);

    for (const answer of [new MessageSendParams(chat.id, "Yes", new RequestedSettings("fake", null, null), providerId, [], [], alice.id, null, false, [mine.id]),
      new MessageSendParams(chat.id, "@Alice @Bob yes", null, null, [], [alice.id, bob.id], null, null, false, [his.id]),
      new MessageSendParams(chat.id, "Go on", null, null, [], [], alice.id)])
      await host.engine.addWaitingAsync(new WaitingMessageAddParams(answer, MessageDelivery.Steer));
    await host.until("the steer", () => steers.length > 0, host.runs());
    const waiting = (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages.map(t => t.message.text).join("|");
    held.resolve();
    await host.adapter.requested(6);
    await host.engine.waitForIdle();

    Assert.areEqual("Go on", steers.join("|"));
    Assert.areEqual("Yes|@Alice @Bob yes", waiting);
    Assert.areEqual(String.empty, await PersonFlagsServiceTests.linesAsync(host));
  }

  @TestMethod
  public async removesAFlagThroughTheTurnsTokenAndKnowsNoFlagsWithoutTheService(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const bob = await PersonFlagsServiceTests.teammateAsync(host, "Bob");
    const answers: Response[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        return;
      const flag = PersonFlag.fromJson((await PersonFlagsServiceTests.dispatchAsync(host, MethodName.PersonFlagAdd, new PersonFlagAddParams(token, "Look").toJson())).payload);
      const remove = new PersonFlagRemoveParams(token, flag.id).toJson();
      answers.push(await PersonFlagsServiceTests.dispatchAsync(host, MethodName.PersonFlagRemove, remove),
        await PersonFlagsServiceTests.dispatchAsync(host, MethodName.PersonFlagRemove, remove));
    };

    await PersonFlagsServiceTests.askAsync(host, chat, "@Bob look", bob);

    Assert.isNull(answers[0]?.info);
    Assert.areEqual(ErrorCode.NotFound, answers[1]?.info?.name);
    Assert.areEqual(0, (await host.personFlags.listAsync()).length);
  }

  @TestMethod
  public async givesAnAnswerToTheOthersAndKeepsTheDefaultTeammatesFlagWhileTheProviderTheChatKeptForItIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const bob = await PersonFlagsServiceTests.teammateAsync(host, "Bob");
    const removed = await host.createProviderAsync("fake", "removed");
    await PersonFlagsServiceTests.askDefaultAsync(host, chat, "Look");
    const flag = await host.personFlags.addAsync(await PersonFlagsServiceTests.replyAsync(host, chat, 0), "Open");
    await PersonFlagsServiceTests.chooseDefaultAsync(host, chat, "default", removed.id);
    await host.providers.deleteAsync(new ProviderIdParams(removed.id));
    const open: string[] = [];

    for (const providerId of [null, (await host.providerOfAsync()).id]) {
      if (!Object.isNull(providerId))
        await PersonFlagsServiceTests.chooseDefaultAsync(host, chat, "default", providerId);
      await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob can do it.", null, null, [], [bob.id], null, null, false, [flag.id]));
      await host.engine.waitForIdle();
      open.push(await PersonFlagsServiceTests.linesAsync(host));
    }

    Assert.areEqual("default|Bob|Bob,default", await PersonFlagsServiceTests.repliersAsync(host, chat, bob));
    Assert.areEqual("Open|", open.join("|"));
  }

  @TestMethod
  public async answersTheDefaultTeammatesFlagInTheModeTheChatHasNowAndNeverInTheOneThatRaisedItSentOrWaiting(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await PersonFlagsServiceTests.teammateAsync(host, "Alice");
    const providerId = (await host.providerOfAsync()).id;
    host.adapter.modeIds = ["default", "read", "bypass"];
    await PersonFlagsServiceTests.chooseDefaultAsync(host, chat, "bypass", providerId);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "Look", new RequestedSettings("fake", null, null, null, "bypass"), providerId));
    await host.engine.waitForIdle();
    const reply = await PersonFlagsServiceTests.replyAsync(host, chat, 0);
    const [sent, queued] = [await host.personFlags.addAsync(reply, "Sent"), await host.personFlags.addAsync(reply, "Queued")];
    await PersonFlagsServiceTests.askAsync(host, chat, "@Alice look", alice);
    await PersonFlagsServiceTests.chooseDefaultAsync(host, chat, "default", providerId);
    await host.chats.setResponderAsync(new ChatResponderParams(chat.id, new ChatResponder(alice.id), true));
    const held = Promise.withResolvers<void>();
    host.adapter.holdTurn = request => request.prompt.includes("@Alice work") ? held.promise : Promise.resolve();

    await host.engine.sendAsync(PersonFlagsServiceTests.answerOf(chat, alice, "Yes", sent));
    await host.engine.waitForIdle();
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice work", null, null, [], [alice.id]));
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(PersonFlagsServiceTests.answerOf(chat, alice, "Yes", queued), MessageDelivery.Queue));
    await PersonFlagsServiceTests.chooseDefaultAsync(host, chat, "read", providerId);
    await host.chats.setResponderAsync(new ChatResponderParams(chat.id, new ChatResponder(alice.id), true));
    held.resolve();
    await host.adapter.requested(5);
    await host.engine.waitForIdle();

    Assert.areEqual("default|Alice|default|Alice|default", await PersonFlagsServiceTests.repliersAsync(host, chat, alice));
    Assert.areEqual("bypass,default,read", [0, 2, 4].map(t => String(host.adapter.requests[t]?.requested.mode)).join(","));
    Assert.areEqual(String.empty, await PersonFlagsServiceTests.linesAsync(host));
  }

  @TestMethod
  public async refusesAnAnswerFromOutsideThatWouldStartTheDefaultTeammateInAModeNeitherTheChatsResponderNorThatTeammateHasNow(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await PersonFlagsServiceTests.teammateAsync(host, "Alice");
    const providerId = (await host.providerOfAsync()).id;
    host.adapter.modeIds = ["default", "bypass"];
    const setDefaultAsync = async (mode: string): Promise<void> => {
      await host.teammates.setDefaultAsync(new DefaultTeammateSetParams(new DefaultTeammate(new RequestedSettings("fake", null, null, null, mode), providerId)));
    };
    await PersonFlagsServiceTests.askDefaultAsync(host, chat, "Look");
    await PersonFlagsServiceTests.askAsync(host, chat, "@Alice look", alice);
    await PersonFlagsServiceTests.chooseDefaultAsync(host, chat, "bypass", providerId);
    await host.chats.setResponderAsync(new ChatResponderParams(chat.id, new ChatResponder(alice.id), true));
    const flag = await host.personFlags.addAsync(await PersonFlagsServiceTests.replyAsync(host, chat, 0), "Raised");
    const answer = PersonFlagsServiceTests.answerOf(chat, alice, "Yes", flag);
    const held = Promise.withResolvers<void>();
    host.adapter.holdTurn = request => request.prompt.includes("@Alice work") ? held.promise : Promise.resolve();
    const failureAsync = async (): Promise<string | null> => (await host.engine.listWaitingAsync(new ChatIdParams(chat.id))).messages[0]?.failure ?? null;

    const refused = await PersonFlagsServiceTests.failureAsync(() => host.engine.refuseRaisedModeAsync(answer));
    await host.engine.refuseRaisedModeAsync(PersonFlagsServiceTests.answerOf(chat, alice, "Yes"));
    await setDefaultAsync("bypass");
    await host.engine.refuseRaisedModeAsync(answer);
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice work", null, null, [], [alice.id]));
    await host.engine.addWaitingAsync(new WaitingMessageAddParams(answer, MessageDelivery.Queue), true);
    await setDefaultAsync("default");
    held.resolve();
    await host.until("the waiting answer is refused", async () => !Object.isNull(await failureAsync()));

    Assert.areEqual([Resources.unchosenModeRefused, Resources.unchosenModeRefused].join("|"), [refused, await failureAsync()].join("|"));
    Assert.areEqual("default|Alice|Alice", await PersonFlagsServiceTests.repliersAsync(host, chat, alice));
    Assert.areEqual("Raised", await PersonFlagsServiceTests.linesAsync(host));
  }

  private static async dispatchAsync(host: CoreHost, method: MethodName, payload: JsonObject | null): Promise<Response> {
    return await host.dispatcher.dispatch(new Request("r1", method, payload));
  }

  private static answerOf(chat: Chat, teammate: Teammate, text: string, ...flags: readonly PersonFlag[]): MessageSendParams {
    return new MessageSendParams(chat.id, text, null, null, [], [], teammate.id, null, false, flags.map(t => t.id));
  }

  private static async linesAsync(host: CoreHost): Promise<string> {
    return (await host.personFlags.listAsync()).map(t => t.line).join(",");
  }

  private static async repliersAsync(host: CoreHost, chat: Chat, ...teammates: readonly Teammate[]): Promise<string> {
    const turns: string[][] = [];
    for (const message of await host.messages.listAsync(new MessageListParams(chat.id, null)))
      if (message.author === MessageAuthor.User)
        turns.push([]);
      else
        turns.at(-1)?.push(teammates.find(t => t.id === message.teammateId)?.name ?? "default");
    return turns.filter(t => t.length > 0).map(t => t.join(",")).join("|");
  }

  private static async askAsync(host: CoreHost, chat: Chat, text: string, teammate: Teammate): Promise<void> {
    await host.engine.sendAsync(new MessageSendParams(chat.id, text, null, null, [], [teammate.id]));
    await host.engine.waitForIdle();
  }

  private static async askDefaultAsync(host: CoreHost, chat: Chat, text: string): Promise<void> {
    await host.engine.sendAsync(new MessageSendParams(chat.id, text, new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
  }

  private static async chooseDefaultAsync(host: CoreHost, chat: Chat, mode: string, providerId: string): Promise<void> {
    await host.chats.setResponderAsync(new ChatResponderParams(chat.id, new ChatResponder(null, new RequestedSettings("fake", null, null, null, mode), providerId), true));
  }

  private static async replyAsync(host: CoreHost, chat: Chat, index: number): Promise<Message> {
    return Listed.at((await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => t.author === MessageAuthor.Provider), index);
  }

  private static async replyIdOfAsync(host: CoreHost, chat: Chat, index: number): Promise<string> {
    return (await PersonFlagsServiceTests.replyAsync(host, chat, index)).id;
  }

  private static async failureAsync(action: () => Promise<unknown>): Promise<string> {
    return (await Assert.throwsAsync(action, Error)).message;
  }

  private static async teammateAsync(host: CoreHost, name: string): Promise<Teammate> {
    return await host.teammates.createAsync(new TeammateCreateParams(name, `${name}'s role`, (await host.providerOfAsync()).id, Harness.Provider, null, null));
  }
}
