/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";

import "@noldova/context.core";
import { ServiceException } from "@noldova/teamrun.services";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources, SignInCheck, TeammateCommand, TurnOutcome } from "@noldova/teamrun.core";
import { AuthStatus, type Chat, ChatIdParams, ChatMemberModeParams, ChatMemberParams, ChatResponder, ChatResponderParams, type ChatStoppedReply, CommandStartParams, DefaultTeammate,
  DefaultTeammateSetParams, DetailKind, ErrorCode, EventName, Harness, MentionToken, Message, MessageAuthor, MessageIdParams, MessageListParams,
  MessageSendParams, type MessageSendResult, MessageStatus, ObservedSettings, OrganizationChat, OrganizationParent, PersonFlag, Provenance, ProviderCreateParams,
  ProviderEnabledParams, ProviderIdParams,
  RequestedSettings, SenderEnvironment, type Teammate, TeammateCreateParams, TeammateIdParams, TeammatePlaceParams } from "@noldova/teamrun.protocol";

import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { EarlierOrganizationChat } from "../../fixtures/earlier-organization-chat.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class SendPlannerTests {
  @TestMethod
  public async sendsAsTheTeammateWhoseRunningTurnGaveTheTokenAndStartsTheTargetChatsTeammate(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, () => Promise.resolve(new TeammateCommand("acme teamrun", { PATH: "/command" })));
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project);
    const team = await SendPlannerTests.teamAsync(host, "Alice", "Bob");
    const alice = Listed.at(team, 0);
    const bob = Listed.at(team, 1);
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        crossed.push(host.engine.sendAsync(SendPlannerTests.from(host, second.id, "@Bob what changed?", [bob])));
      await Promise.allSettled(crossed);
    };

    const asked = await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const result = await Listed.at(crossed, 0);
    await host.engine.waitForIdle();

    Assert.isNull(asked.sent.sender);
    const sent = await SendPlannerTests.messageAsync(host, result.sent.id);
    Assert.areEqual(MessageAuthor.User, sent.author);
    Assert.areEqual([first.id, alice.id, "Alice"].join(","), [sent.sender?.chatId, sent.sender?.teammateId, sent.sender?.name].join(","));
    Assert.areEqual(MessageStatus.Completed, (await SendPlannerTests.messageAsync(host, Listed.at(result.replies, 0).id)).status);
    Assert.areEqual(bob.id, Listed.at(result.replies, 0).teammateId);
    Assert.isTrue(Listed.at(host.adapter.requests, 1).prompt.endsWith(`From @Alice in chat "Release plan" (${first.id}): @Bob what changed?`));
    const tokens = host.adapter.requests.map(t => SenderEnvironment.read(t.environment) ?? String.empty);
    Assert.areEqual("PATH,TEAMRUN_SENDER_TOKEN", Object.keys(Listed.at(host.adapter.requests, 0).environment).join(","));
    Assert.areEqual("/command", Listed.at(host.adapter.requests, 0).environment["PATH"]);
    Assert.isTrue(tokens.every(t => /^[A-Za-z0-9_-]{43}$/.test(t)));
    Assert.areNotEqual(tokens[0], tokens[1]);
    Assert.areEqual(Resources.formatTeammateInstructions("Bob's role", "acme teamrun", false, null, host.adapter.requests.at(1)?.scratchDirectory ?? null), host.adapter.requests.at(1)?.instructions);
    Assert.isTrue(host.listener.events.some(t => t.name === EventName.MessageCreated && Message.fromJson(t.payload).sender?.teammateId === alice.id));
    Assert.isNotNull(await host.chats.findMemberAsync(new ChatMemberParams(second.id, bob.id)));
  }

  @TestMethod
  public async readsATeammatesSendByTheQuoteRuleSoAQuotedNameStartsNoOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const team = await SendPlannerTests.teamAsync(host, "Alice", "Bob", "Opus");
    const alice = Listed.at(team, 0);
    const bob = Listed.at(team, 1);
    const opus = Listed.at(team, 2);
    const text = "\"@Opus hi\" is her chat.\n@Bob what changed?";
    const crossed: Promise<MessageSendResult>[] = [];
    const refusals: unknown[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length !== 1)
        return;
      const refused = host.engine.sendAsync(SendPlannerTests.from(host, second.id, text, [opus, bob])).catch((t: unknown) => refusals.push(t));
      crossed.push(host.engine.sendAsync(SendPlannerTests.from(host, second.id, text, [bob])));
      await Promise.allSettled([refused, ...crossed]);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const result = await Listed.at(crossed, 0);
    await host.engine.waitForIdle();

    const refusal = refusals.at(0);
    Assert.isInstanceOf(refusal, ServiceException);
    Assert.areEqual(ErrorCode.Conflict, refusal.info.name);
    Assert.areEqual(bob.id, (await SendPlannerTests.messageAsync(host, result.sent.id)).mentions.map(t => t.teammateId).join(","));
    Assert.areEqual(bob.id, result.replies.map(t => t.teammateId).join(","));
    Assert.isNull(await host.chats.findMemberAsync(new ChatMemberParams(second.id, opus.id)));
  }

  @TestMethod
  @TestData("I asked @Bob about it.", "Bob", "Dan")
  @TestData("I read both changes (@Bob's local commits) and found nothing.", "Bob", "Dan")
  @TestData("Both changes are in.\n@Bob, please check them.", "Bob", "Bob")
  @TestData("@Bob and @Carol, please check them.", "Bob,Carol", "Bob,Carol")
  @TestData("@Bob, compare it with what @Carol wrote.", "Bob,Carol", "Bob")
  @TestData("Please check:\n- **@Bob**: the code.\n- @Carol: the docs.", "Bob,Carol", "Bob,Carol")
  public async startsOnlyTheTeammatesATeammatesSendAddressesAndKeepsEveryOtherNameAsAMention(text: string, named: string, started: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const team = await SendPlannerTests.teamAsync(host, "Alice", "Bob", "Carol", "Dan");
    const alice = Listed.at(team, 0);
    const dan = Listed.at(team, 3);
    await host.chats.addMemberAsync(new ChatMemberParams(second.id, dan.id));
    await host.chats.setResponderAsync(new ChatResponderParams(second.id, new ChatResponder(dan.id)));
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (crossed.length === 0)
        crossed.push(host.engine.sendAsync(SendPlannerTests.from(host, second.id, text, team.filter(t => named.split(",").includes(t.name)))));
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask around", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const result = await Listed.at(crossed, 0);
    await host.engine.waitForIdle();

    Assert.areEqual(started, result.replies.map(t => t.teammateName).join(","));
    Assert.areEqual(named, (await SendPlannerTests.messageAsync(host, result.sent.id)).mentions.map(t => t.name).join(","));
    Assert.areEqual(team.filter(t => t !== dan && started.split(",").includes(t.name)).map(t => t.id).join(","), result.addressedTeammateIds?.join(","));
    for (const teammate of team.slice(1, 3)) {
      const member = await host.chats.findMemberAsync(new ChatMemberParams(second.id, teammate.id));
      Assert.areEqual(started.split(",").includes(teammate.name), !Object.isNull(member));
    }
  }

  @TestMethod
  public async saysWhomATeammatesSendAddressesWhenAFirstWordFitsTwoAndSaysNothingOfAPersonsSend(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const team = await SendPlannerTests.teamAsync(host, "Alice", "Code Reviewer", "Code Writer", "Dan");
    const alice = Listed.at(team, 0);
    const dan = Listed.at(team, 3);
    await host.chats.addMemberAsync(new ChatMemberParams(second.id, dan.id));
    await host.chats.setResponderAsync(new ChatResponderParams(second.id, new ChatResponder(dan.id)));
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (crossed.length === 0)
        crossed.push(host.engine.sendAsync(SendPlannerTests.from(host, second.id, "@Code, look at what @Code Reviewer wrote.", [Listed.at(team, 1)])));
      await Promise.allSettled(crossed);
    };

    const asked = await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask around", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const result = await Listed.at(crossed, 0);
    await host.engine.waitForIdle();

    Assert.isNull(asked.addressedTeammateIds);
    Assert.areEqual("Dan", result.replies.map(t => t.teammateName).join(","));
    Assert.areEqual("[]", JSON.stringify(result.addressedTeammateIds));
  }

  @TestMethod
  public async handsOffToATeammateTheTurnsSendOnlyNamedInsideASentence(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const team = await SendPlannerTests.teamAsync(host, "Alice", "Bob");
    const alice = Listed.at(team, 0);
    const bob = Listed.at(team, 1);
    host.adapter.turnTexts = [["Sent.\n@Bob, please check it."], ["Checked."]];
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (crossed.length === 0)
        crossed.push(host.engine.sendAsync(SendPlannerTests.from(host, second.id, "I'll ask @Bob to check it.", [bob])));
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    Assert.areEqual(0, (await Listed.at(crossed, 0)).replies.length);
    Assert.areEqual([alice.id, bob.id].join(","), (await SendPlannerTests.chatAsync(host, first.id)).filter(t => t.author === MessageAuthor.Provider)
      .map(t => t.teammateId).join(","));
  }

  @TestMethod
  public async neverStartsTheTeammateASendNamesAsItsSenderOrGivesAsItsResponderAndLetsTheGivenResponderAnswerWhenNoOneElseIsNamed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const team = await SendPlannerTests.teamAsync(host, "Alice", "Bob", "Carol");
    const alice = Listed.at(team, 0);
    const bob = Listed.at(team, 1);
    const carol = Listed.at(team, 2);
    await host.chats.addMemberAsync(new ChatMemberParams(second.id, carol.id));
    const results: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length !== 1)
        return;
      const token = SenderEnvironment.read(Listed.at(host.adapter.requests, 0).environment);
      results.push(host.engine.sendAsync(SendPlannerTests.from(host, second.id, "Hi, this is @Alice from the other chat.\n@Bob what changed?", [alice, bob])));
      results.push(host.engine.sendAsync(new MessageSendParams(second.id, "Hi, this is @Alice", null, null, [], [alice.id], carol.id, token)));
      results.push(host.engine.sendAsync(SendPlannerTests.from(host, second.id, "This is @Alice", [alice])));
      results.push(host.engine.sendAsync(new MessageSendParams(second.id, "Over to me", null, null, [], [], alice.id, token)));
      await Promise.allSettled(results);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const sent = await Promise.all(results);
    const named = Listed.at(sent, 0);
    const given = Listed.at(sent, 1);
    const alone = Listed.at(sent, 2);
    const itself = Listed.at(sent, 3);
    await host.engine.waitForIdle();

    Assert.areEqual([alice.id, bob.id].join(","), (await SendPlannerTests.messageAsync(host, named.sent.id)).mentions.map(t => t.teammateId).join(","));
    Assert.areEqual(bob.id, named.replies.map(t => t.teammateId).join(","));
    Assert.areEqual(alice.id, (await SendPlannerTests.messageAsync(host, given.sent.id)).mentions.map(t => t.teammateId).join(","));
    Assert.areEqual(carol.id, given.replies.map(t => t.teammateId).join(","));
    Assert.areEqual(0, alone.replies.length);
    Assert.isNotNull(await host.messages.findAsync(alone.sent.id));
    Assert.areEqual(0, itself.replies.length);
    Assert.isNotNull(await host.messages.findAsync(itself.sent.id));
    Assert.isNull(await host.chats.findMemberAsync(new ChatMemberParams(second.id, alice.id)));
    Assert.isFalse((await SendPlannerTests.chatAsync(host, second.id)).some(t => t.teammateId === alice.id));
  }

  @TestMethod
  public async answersATeammatesSendNamingNoOneByTheTeammateOrDefaultTeammateTheTargetChatChoseAndPostsItForNoOneOtherwise(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const team = await SendPlannerTests.teamAsync(host, "Alice", "Bob", "Carol", "Dave");
    const alice = Listed.at(team, 0);
    const bob = Listed.at(team, 1);
    const carol = Listed.at(team, 2);
    const dave = Listed.at(team, 3);
    const spare = await host.createProviderAsync("fake", "Spare");
    const lost = await host.createProviderAsync("fake", "Lost");
    const off = await host.createProviderAsync("fake", "Off");
    const chat = async (members: readonly Teammate[], chosen: Teammate | ChatResponder | null): Promise<string> => {
      const target = await host.createChatAsync(project);
      for (const member of members)
        await host.chats.addMemberAsync(new ChatMemberParams(target.id, member.id));
      const responder = Object.isNull(chosen) || chosen instanceof ChatResponder ? chosen : new ChatResponder(chosen.id);
      await host.chats.setResponderAsync(new ChatResponderParams(target.id, responder));
      return target.id;
    };
    const chosenBob = await chat([bob, carol], bob);
    const chosenSender = await chat([alice, bob], alice);
    const chosenGone = await chat([dave], dave);
    const chosenOutside = await chat([bob], carol);
    const unchosen = await chat([bob], null);
    const overridden = await chat([bob, carol], bob);
    const chosenDefault = await chat([], new ChatResponder(null, new RequestedSettings("fake", "m2", "high"), spare.id));
    const chosenUnknown = await chat([], new ChatResponder(null, new RequestedSettings("missing", null, null)));
    const chosenProviderGone = await chat([], new ChatResponder(null, new RequestedSettings("fake", null, null), lost.id));
    const chosenNoProvider = await chat([], new ChatResponder(null, new RequestedSettings("fake", null, null)));
    const chosenProviderDisabled = await chat([], new ChatResponder(null, new RequestedSettings("fake", null, null), off.id));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(off.id, false));
    await host.teammates.deleteAsync(new TeammateIdParams(dave.id));
    await host.providers.deleteAsync(new ProviderIdParams(lost.id));
    const results: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length !== 1)
        return;
      const token = SenderEnvironment.read(Listed.at(host.adapter.requests, 0).environment);
      for (const target of [chosenBob, chosenSender, chosenGone, chosenOutside, unchosen, chosenDefault, chosenUnknown, chosenProviderGone,
        chosenNoProvider, chosenProviderDisabled])
        results.push(host.engine.sendAsync(new MessageSendParams(target, "What changed?", null, null, [], [], null, token)));
      results.push(host.engine.sendAsync(new MessageSendParams(overridden, "What changed?", null, null, [], [], carol.id, token)));
      results.push(host.engine.sendAsync(new MessageSendParams(chosenBob, "This is @Alice", null, null, [], [alice.id], null, token)));
      await Promise.allSettled(results);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask around", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const sent = await Promise.all(results);
    const answered = sent.map(t => t.replies.map(u => u.teammateId ?? "default").join("+"));
    await host.engine.waitForIdle();

    Assert.areEqual([bob.id, "", "", "", "", "default", "", "", "", "", carol.id, bob.id].join(","), answered.join(","));
    Assert.isNull(await host.chats.findMemberAsync(new ChatMemberParams(chosenOutside, carol.id)));
    const defaultReply = await SendPlannerTests.messageAsync(host, Listed.at(Listed.at(sent, 5).replies, 0).id);
    const fallback = defaultReply.provenance;
    Assert.isNotNull(fallback);
    Assert.areEqual(`fake m2 high ${spare.id}`, `${fallback.requested.kind} ${fallback.requested.model} ${fallback.requested.effort} ${fallback.providerId}`);
    Assert.areEqual(MessageStatus.Completed, defaultReply.status);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async startsAnOrganizationChatsTeammateForATeammatesMessageThatNamesNobodyWhoeverIsChosenThere(asksForSettings: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const lead = await SendPlannerTests.placedTeammateAsync(host, "Alice");
    const report = await SendPlannerTests.placedTeammateAsync(host, "Bob");
    const first = await host.createChatAsync(await host.openProjectAsync());
    const target = await SendPlannerTests.organizationChatAsync(host, report);
    const settings = new RequestedSettings("fake", null, null);
    const providerId = (await host.providerOfAsync()).id;
    const responders = [new ChatResponder(null, settings, providerId), new ChatResponder(lead.id), null];
    const asked: string[] = [];
    const answered: string[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length !== 1)
        return;
      const token = SenderEnvironment.read(Listed.at(host.adapter.requests, 0).environment);
      for (const responder of responders) {
        await host.chats.setResponderAsync(new ChatResponderParams(target.id, responder, true));
        const params = asksForSettings ? new MessageSendParams(target.id, "Is it done?", settings, providerId, [], [], null, token)
          : new MessageSendParams(target.id, "Is it done?", null, null, [], [], null, token);
        asked.push(String((await host.engine.describeSendAsync(params))?.starts));
        answered.push((await host.engine.sendAsync(params)).replies.map(t => t.teammateId ?? "default").join("+"));
        ChangeSignal.notify();
      }
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [lead.id]));
    await host.until("Alice's messages", () => answered.length === responders.length);
    const replies = (await SendPlannerTests.chatAsync(host, target.id)).filter(t => t.author === MessageAuthor.Provider);

    Assert.areEqual("Bob,Bob,Bob", asked.join(","));
    Assert.areEqual([report.id, report.id, report.id].join(","), answered.join(","));
    Assert.areEqual([report.id, report.id, report.id].join(","), replies.map(t => t.teammateId).join(","));
  }

  @TestMethod
  public async startsNobodyInAnOrganizationChatForItsOwnTeammatesMessageAndBringsItsTeammateBackForAnothersOnceItWasTakenOut(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const lead = await SendPlannerTests.placedTeammateAsync(host, "Alice");
    const report = await SendPlannerTests.placedTeammateAsync(host, "Bob");
    const first = await host.createChatAsync(await host.openProjectAsync());
    const own = await SendPlannerTests.organizationChatAsync(host, lead);
    const left = await SendPlannerTests.organizationChatAsync(host, report);
    const chosen = new ChatResponder(null, new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id);
    for (const chat of [own, left])
      await host.chats.setResponderAsync(new ChatResponderParams(chat.id, chosen, true));
    await host.chats.removeMemberAsync(new ChatMemberParams(left.id, report.id));
    const started: number[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length !== 1)
        return;
      for (const chat of [own, left])
        started.push((await host.engine.sendAsync(SendPlannerTests.from(host, chat.id, "Is it done?", []))).replies.length);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask around", null, null, [], [lead.id]));
    await host.adapter.requested(2);
    await host.engine.waitForIdle();

    Assert.areEqual("0,1", started.join(","));
    Assert.areEqual(1, (await SendPlannerTests.chatAsync(host, own.id)).length);
    Assert.areEqual(`${report.id}:${MessageStatus.Completed}`, (await SendPlannerTests.chatAsync(host, left.id)).filter(t => t.author === MessageAuthor.Provider).map(t => `${t.teammateId ?? "default"}:${t.status}`).join(","));
    Assert.isNotNull(await host.chats.findMemberAsync(new ChatMemberParams(left.id, report.id)));
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async wakesAnOrganizationChatsTeammateOnceItsBackgroundCommandEndsWhileTheDefaultTeammateIsChosenThere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const lead = await SendPlannerTests.placedTeammateAsync(host, "Alice");
    const report = await SendPlannerTests.placedTeammateAsync(host, "Bob");
    const first = await host.createChatAsync(await host.openProjectAsync());
    const target = await SendPlannerTests.organizationChatAsync(host, report);
    await host.chats.setResponderAsync(new ChatResponderParams(target.id,
      new ChatResponder(null, new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id), true));
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        await host.engine.sendAsync(SendPlannerTests.from(host, target.id, "Run the tests", []));
      else if (host.adapter.requests.length === 2)
        await host.engine.startCommandAsync(new CommandStartParams(SenderEnvironment.read(Listed.at(host.adapter.requests, 1).environment) ?? String.empty,
          "npm test", "Run the tests"));
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [lead.id]));
    host.events.subscribe({ onEvent: () => ChangeSignal.notify() });
    await host.until("the report's first reply", async () => (await SendPlannerTests.chatAsync(host, target.id))
      .some(t => t.author === MessageAuthor.Provider && t.status === MessageStatus.Completed));
    Listed.at(host.commands.started, 0).end(0);
    await host.adapter.requested(3);
    await host.engine.waitForIdle();
    const replies = (await SendPlannerTests.chatAsync(host, target.id)).filter(t => t.author === MessageAuthor.Provider);

    Assert.areEqual([report.id, report.id].join(","), replies.map(t => t.teammateId ?? "default").join(","));
  }

  @TestMethod
  public async givesTheDefaultTeammateTheNoteAndATokenThatItsTurnsEndRevokes(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, () => Promise.resolve(new TeammateCommand("acme teamrun", { PATH: "/command" })));
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const chat = await host.createChatAsync(await host.openProjectAsync());
    const target = await host.createChatAsync(await host.openProjectAsync());

    await host.engine.sendAsync(new MessageSendParams(chat.id, "Hi", new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    const ended = await Assert.throwsAsync(() => host.engine.sendAsync(SendPlannerTests.from(host, target.id, "Hi", [])), ServiceException);

    Assert.areEqual(Resources.formatTeammateInstructions(null, "acme teamrun", false, null, host.adapter.requests.at(0)?.scratchDirectory ?? null), host.adapter.requests.at(0)?.instructions);
    Assert.areEqual("PATH,TEAMRUN_SENDER_TOKEN", Object.keys(Listed.at(host.adapter.requests, 0).environment).join(","));
    Assert.isTrue(/^[A-Za-z0-9_-]{43}$/.test(SenderEnvironment.read(Listed.at(host.adapter.requests, 0).environment) ?? String.empty));
    Assert.areEqual(ErrorCode.Unauthorized, ended.info.name);
    Assert.areEqual(0, (await SendPlannerTests.chatAsync(host, target.id)).length);
  }

  @TestMethod
  public async answersADefaultTeammatesSendNamingNoOneByTheOtherChatsChosenDefaultTeammateWithThatChatsSettingsAndProvider(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Fixes");
    const provider = await host.createProviderAsync("fake", "Fixes");
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    await host.chats.setResponderAsync(new ChatResponderParams(second.id, new ChatResponder(null, new RequestedSettings("fake", "m2", "high"), provider.id)));
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        crossed.push(host.engine.sendAsync(SendPlannerTests.from(host, second.id, "What changed?", [])));
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "Ask the other chat", new RequestedSettings("fake", "m1", null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    await host.until("the crossed send", () => crossed.length === 1, host.runs());
    const asked = Listed.at(await Promise.all(crossed), 0);
    await host.engine.waitForIdle();

    const sender = (await SendPlannerTests.messageAsync(host, asked.sent.id)).sender;
    Assert.areEqual([first.id, "null", "Fake provider · fake"].join(","), [sender?.chatId, String(sender?.teammateId), sender?.name].join(","));
    Assert.areEqual(1, asked.replies.length);
    const reply = await SendPlannerTests.messageAsync(host, Listed.at(asked.replies, 0).id);
    Assert.areEqual(`${second.id} null fake m2 high ${provider.id}`, [reply.chatId, String(reply.teammateId), reply.provenance?.requested.kind,
      reply.provenance?.requested.model, reply.provenance?.requested.effort, reply.provenance?.providerId].join(" "));
    Assert.areEqual(MessageStatus.Completed, reply.status);
    Assert.isTrue(host.adapter.requests[1]?.prompt.endsWith(`From the default teammate (Fake provider · fake) in chat "Release plan" (${first.id}): What changed?`) === true);
  }

  @TestMethod
  public async namesEachDefaultTeammatesSendByItsProviderAsTheWindowNamesItsRepliesAndByTheKindForAGoneOrOwnNamedProviderOrOneTooLong(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const inbox = await host.createChatAsync(project, "Inbox");
    const gone = await host.createProviderAsync("fake", "Gone");
    const providers = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Personal"),
      await host.createProviderAsync("fake", "Fake provider"),
      await host.providers.createAsync(new ProviderCreateParams("fake", "L".repeat(90), join(host.directory.path, "profiles", "long")))];
    const runs = [...providers.map(t => t.id), gone.id];
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (crossed.length >= host.adapter.requests.length)
        return;
      if (crossed.length === runs.length - 1)
        await host.providers.deleteAsync(new ProviderIdParams(gone.id));
      crossed.push(host.engine.sendAsync(SendPlannerTests.from(host, inbox.id, "Done here", [])));
      await Promise.allSettled(crossed);
    };

    for (const [index, providerId] of runs.entries()) {
      const chat = await host.createChatAsync(project, `Chat ${index}`);
      await host.engine.sendAsync(new MessageSendParams(chat.id, "Tell the inbox", new RequestedSettings("fake", null, null), providerId));
      await host.engine.waitForIdle();
    }
    const sent = await Promise.all(crossed);

    Assert.areEqual(["Fake provider · Work", "Fake provider · Personal", ...Array<string>(3).fill("Fake provider")].join("|"),
      (await Promise.all(sent.map(t => host.messages.findAsync(t.sent.id)))).map(t => t?.sender?.name).join("|"));
    Assert.areEqual(0, sent.reduce((count, t) => count + t.replies.length, 0));
  }

  @TestMethod
  public async sendsAsTheChatsDefaultTeammateUnderItsProvidersNameAndTheAnswerReachesItsChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Fixes");
    const bob = Listed.at(await SendPlannerTests.teamAsync(host, "Bob"), 0);
    const provider = await host.createProviderAsync("fake", "Home");
    await host.chats.setResponderAsync(new ChatResponderParams(first.id, new ChatResponder(null, new RequestedSettings("fake", "m3", null), provider.id)));
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1) {
        crossed.push(host.engine.sendAsync(SendPlannerTests.from(host, second.id, "@Bob what changed?", [bob])));
        crossed.push(host.engine.sendAsync(SendPlannerTests.from(host, first.id, "A note to this chat", [])));
      }
      else if (host.adapter.requests.length === 2)
        crossed.push(host.engine.sendAsync(SendPlannerTests.from(host, first.id, "The login fix", [])));
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "Ask Bob", new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();
    await host.until("three crossed sends", () => crossed.length === 3, host.runs());
    const results = await Promise.all(crossed);
    const asked = Listed.at(results, 0);
    const own = Listed.at(results, 1);
    const answer = Listed.at(results, 2);
    const answerReplyId = Listed.at(answer.replies, 0).id;
    await host.until("the completed answer", async () => (await host.messages.findAsync(answerReplyId))?.status === MessageStatus.Completed, host.runs());
    await host.engine.waitForIdle();

    const sent = await SendPlannerTests.messageAsync(host, asked.sent.id);
    Assert.areEqual([first.id, "null", "Fake provider · fake"].join(","), [sent.sender?.chatId, String(sent.sender?.teammateId), sent.sender?.name].join(","));
    Assert.isTrue(host.adapter.requests[1]?.prompt.endsWith(`From the default teammate (Fake provider · fake) in chat "Release plan" (${first.id}): @Bob what changed?`) === true);
    Assert.areEqual(0, own.replies.length);
    Assert.areEqual(bob.id, (await SendPlannerTests.messageAsync(host, answer.sent.id)).sender?.teammateId);
    Assert.areEqual("null m3", answer.replies.map(t => `${t.teammateId} ${t.provenance?.requested.model}`).join(","));
    Assert.areEqual(MessageStatus.Completed, (await SendPlannerTests.messageAsync(host, answerReplyId)).status);
    Assert.isTrue(Listed.at(host.adapter.requests, 2).prompt.endsWith(`From @Bob in chat "Fixes" (${second.id}): The login fix`));
  }

  @TestMethod
  public async givesATeammateOnlyItsRoleThePlanToolLineAndTokenWhenTheAppHasNoCommandForIt(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, undefined, () => Promise.resolve(null));
    const chat = await host.createChatAsync(await host.openProjectAsync());
    const alice = Listed.at(await SendPlannerTests.teamAsync(host, "Alice"), 0);

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice hi", null, null, [], [alice.id]));
    await host.engine.waitForIdle();

    Assert.areEqual(`Alice's role\n\n${Resources.planToolInstructions}\n${Resources.formatScratchNote(host.context.chatScratch.pathOf(chat.id))}`,
      host.adapter.requests.at(0)?.instructions);
    Assert.areEqual("TEAMRUN_SENDER_TOKEN", Object.keys(Listed.at(host.adapter.requests, 0).environment).join(","));
  }

  @TestMethod
  public async listsAReplyAnotherChatsTeammateSendsBetweenTwoStopsInOnlyOneOfThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Plans");
    const second = await host.createChatAsync(project, "Fixes");
    const team = await SendPlannerTests.teamAsync(host, "Bob", "Carol", "Dana");
    const bob = Listed.at(team, 0);
    const carol = Listed.at(team, 1);
    const dana = Listed.at(team, 2);
    const bobHeld = Promise.withResolvers<void>();
    host.adapter.holdTurn = request => request === host.adapter.requests[0] ? bobHeld.promise : Promise.resolve();
    const stops: Promise<readonly ChatStoppedReply[]>[] = [];
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = () => {
      if (host.adapter.requests.length === 2 && crossed.length === 0)
        crossed.push(host.engine.sendAsync(SendPlannerTests.from(host, second.id, "@Carol help Bob", [carol])).then(t => {
          stops.push(host.engine.cancelChatAsync(new ChatIdParams(second.id)));
          return t;
        }));
      return crossed[0];
    };

    const started = await host.engine.sendAsync(new MessageSendParams(second.id, "@Bob start", null, null, [], [bob.id]));
    await host.adapter.requested(1);
    stops.push(host.engine.cancelChatAsync(new ChatIdParams(second.id)));
    await host.engine.sendAsync(new MessageSendParams(first.id, "@Dana ask Carol", null, null, [], [dana.id]));
    await host.until("the second Stop", () => stops.length === 2, host.runs());
    const carolReply = Listed.at((await Listed.at(crossed, 0)).replies, 0);
    bobHeld.resolve();
    const stopped = await Promise.all(stops);
    const before = Listed.at(stopped, 0);
    const after = Listed.at(stopped, 1);
    await host.engine.waitForIdle();

    Assert.areEqual(MessageStatus.Cancelled, (await SendPlannerTests.messageAsync(host, carolReply.id)).status);
    Assert.areEqual(`${Listed.at(started.replies, 0).id},${carolReply.id}|`, `${before.map(t => t.reply.id).join(",")}|${after.map(t => t.reply.id).join(",")}`);
  }

  @TestMethod
  public async queuesATeammatesMessageToItsBusyChatAfterTheRunningReplyAndStillRefusesThePersons(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const second = await host.createChatAsync(project, "Fixes");
    const team = await SendPlannerTests.teamAsync(host, "Bob", "Carol");
    const bob = Listed.at(team, 0);
    const carol = Listed.at(team, 1);
    const providerId = (await host.providerOfAsync()).id;
    const crossed: Promise<MessageSendResult>[] = [];
    const refusals: unknown[] = [];
    host.adapter.afterDetails = () => {
      if (host.adapter.requests.length === 1) {
        crossed.push(host.engine.sendAsync(SendPlannerTests.from(host, second.id, "@Carol help Bob", [carol])));
        void host.engine.sendAsync(new MessageSendParams(second.id, "busy", new RequestedSettings("fake", null, null), providerId)).catch((t: unknown) => refusals.push(t));
      }
      return crossed[0];
    };

    const started = await host.engine.sendAsync(new MessageSendParams(second.id, "@Bob start", null, null, [], [bob.id]));
    await host.engine.waitForIdle();
    const result = await Listed.at(crossed, 0);

    const refusal = refusals.at(0);
    Assert.isInstanceOf(refusal, ServiceException);
    Assert.areEqual(ErrorCode.Conflict, refusal.info.name);
    Assert.areEqual(1, result.replies.length);
    Assert.areEqual(MessageStatus.Pending, Listed.at(result.replies, 0).status);
    const bobReply = await SendPlannerTests.messageAsync(host, Listed.at(started.replies, 0).id);
    const carolReply = await SendPlannerTests.messageAsync(host, Listed.at(result.replies, 0).id);
    Assert.areEqual(MessageStatus.Completed, carolReply.status);
    const carolStarted = carolReply.startedAt;
    const bobEnded = bobReply.endedAt;
    Assert.isNotNull(carolStarted);
    Assert.isNotNull(bobEnded);
    Assert.isTrue(carolStarted >= bobEnded);
    Assert.areEqual(2, host.adapter.requests.length);
    Assert.isTrue(Listed.at(host.adapter.requests, 1).prompt.includes(`From @Bob in chat "Fixes" (${second.id}): @Carol help Bob`));
    Assert.areEqual("Bob,Carol", (await SendPlannerTests.chatAsync(host, second.id)).filter(t => t.author === MessageAuthor.Provider).map(t => t.teammateName).join(","));
    Assert.areEqual(0, host.engine.activeRunCount);
  }

  @TestMethod
  public async refusesAForgedTokenOrOneWhoseTurnEndedAndAMissingOrBusyChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const team = await SendPlannerTests.teamAsync(host, "Alice", "Bob");
    const alice = Listed.at(team, 0);
    const bob = Listed.at(team, 1);
    await host.messages.insertAsync(new Message("open", second.id, 0, MessageAuthor.Provider, null, MessageStatus.Running, [],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), "t", "t", null));
    const refusal = async (params: MessageSendParams): Promise<ServiceException> => Assert.throwsAsync(() => host.engine.sendAsync(params), ServiceException);
    const during: Promise<ServiceException>[] = [];
    host.adapter.afterDetails = () => {
      during.push(refusal(SendPlannerTests.from(host, "missing", "@Bob hi", [bob])));
      during.push(refusal(SendPlannerTests.from(host, second.id, "@Bob hi", [bob])));
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const refused = await Promise.all(during);
    const target = Listed.at(refused, 0);
    const busy = Listed.at(refused, 1);
    const ended = await refusal(SendPlannerTests.from(host, first.id, "@Bob hi", [bob]));
    const forged = await refusal(new MessageSendParams(first.id, "@Bob hi", null, null, [], [bob.id], null, "forged"));

    Assert.areEqual([ErrorCode.NotFound, ErrorCode.Conflict, ErrorCode.Unauthorized, ErrorCode.Unauthorized].join(","),
      [target, busy, ended, forged].map(t => t.info.name).join(","));
    Assert.areEqual(Resources.senderTurnEnded, ended.message);
    Assert.areEqual(0, ended.info.arguments.length);
    Assert.areEqual("open", (await SendPlannerTests.chatAsync(host, second.id)).map(t => t.id).join(","));
    Assert.areEqual(2, (await SendPlannerTests.chatAsync(host, first.id)).length);
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async refusesATeammatesSendThatAsksForAnUnrestrictedModeAndSendsOneThatAsksForAnotherMode(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const third = await host.createChatAsync(project);
    const alice = Listed.at(await SendPlannerTests.teamAsync(host, "Alice"), 0);
    const providerId = (await host.providerOfAsync()).id;
    host.adapter.modeIds = ["default", "bypass"];
    host.adapter.asksBeforeEditsModes = ["default"];
    host.adapter.unrestrictedModes = ["bypass"];
    const during: Promise<unknown>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length !== 1)
        return;
      const token = SenderEnvironment.read(Listed.at(host.adapter.requests, 0).environment);
      const asking = (chatId: string, mode: string): MessageSendParams =>
        new MessageSendParams(chatId, "Check the build", new RequestedSettings("fake", null, null, null, mode), providerId, [], [], null, token);
      during.push(Assert.throwsAsync(() => host.engine.sendAsync(asking(second.id, "bypass")), ServiceException));
      during.push(host.engine.sendAsync(asking(third.id, "default")));
      await Promise.allSettled(during);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice check the build", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const refused = Listed.at(await Promise.all(during), 0);
    await host.engine.waitForIdle();
    Assert.isInstanceOf(refused, ServiceException);

    Assert.areEqual(ErrorCode.Unauthorized, refused.info.name);
    Assert.areEqual(Resources.unrestrictedModeRefused, refused.message);
    Assert.areEqual("fake,bypass", refused.info.arguments.join(","));
    Assert.areEqual(0, (await SendPlannerTests.chatAsync(host, second.id)).length);
    Assert.areEqual("null,default", host.adapter.requests.map(t => String(t.requested.mode)).join(","));
  }

  @TestMethod
  public async refusesAModeNoOneChoseWithNoTokenAndPassesTheChatsChosenModeTheDefaultTeammatesOrNone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const providerId = (await host.providerOfAsync()).id;
    host.adapter.modeIds = ["default", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const asking = (chatId: string, mode: string | null): MessageSendParams =>
      new MessageSendParams(chatId, "Check the build", new RequestedSettings("fake", null, null, null, mode), providerId);
    const passes = (params: MessageSendParams): Promise<boolean> => host.engine.refuseRaisedModeAsync(params).then(() => true, () => false);

    const refused = await Assert.throwsAsync(() => host.engine.refuseRaisedModeAsync(asking(chat.id, "bypass")), ServiceException);
    const restricted = [await passes(asking(chat.id, "default")), await passes(asking(chat.id, null))];
    await host.chats.setResponderAsync(new ChatResponderParams(chat.id, new ChatResponder(null, new RequestedSettings("fake", null, null, null, "bypass"),
      providerId), true));
    const chosen = [await passes(asking(chat.id, "bypass")), await passes(asking(other.id, "bypass"))];
    await host.teammates.setDefaultAsync(new DefaultTeammateSetParams(new DefaultTeammate(new RequestedSettings("fake", null, null, null, "bypass"), providerId)));
    const byDefault = await passes(asking(other.id, "bypass"));

    Assert.areEqual(ErrorCode.Unauthorized, refused.info.name);
    Assert.areEqual(Resources.unchosenModeRefused, refused.message);
    Assert.areEqual(JSON.stringify([false, true]), JSON.stringify(restricted));
    Assert.areEqual(JSON.stringify([true, false]), JSON.stringify(chosen));
    Assert.isTrue(byDefault);
  }

  @TestMethod
  public async refusesAModeThatActsWithoutAskingWhenThePersonChoseOneThatAsks(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const providerId = (await host.providerOfAsync()).id;
    host.adapter.modeIds = ["default", "acceptEdits", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const manual = new RequestedSettings("fake", null, null, null, "default");
    await host.chats.setResponderAsync(new ChatResponderParams(chat.id, new ChatResponder(null, manual, providerId), true));
    await host.teammates.setDefaultAsync(new DefaultTeammateSetParams(new DefaultTeammate(manual, providerId)));

    const refused = await Assert.throwsAsync(() => host.engine.refuseRaisedModeAsync(
      new MessageSendParams(chat.id, "Edit the build", new RequestedSettings("fake", null, null, null, "acceptEdits"), providerId)), ServiceException);

    Assert.areEqual(`${ErrorCode.Unauthorized} fake,acceptEdits`, `${refused.info.name} ${refused.info.arguments.join(",")}`);
  }

  @TestMethod
  public async refusesAnUnrestrictedModeTheChatsChosenOrTheDefaultTeammatesModeNamesOnlyUnderAnotherKind(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const providerId = (await host.providerOfAsync()).id;
    host.adapter.modeIds = ["default", "bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const elsewhere = new RequestedSettings("other", null, null, null, "bypass");
    await host.chats.setResponderAsync(new ChatResponderParams(chat.id, new ChatResponder(null, elsewhere, null), true));
    await host.teammates.setDefaultAsync(new DefaultTeammateSetParams(new DefaultTeammate(elsewhere, null)));

    const refused = await Assert.throwsAsync(() => host.engine.refuseRaisedModeAsync(
      new MessageSendParams(chat.id, "Check the build", new RequestedSettings("fake", null, null, null, "bypass"), providerId)), ServiceException);

    Assert.areEqual(ErrorCode.Unauthorized, refused.info.name);
  }

  @TestMethod
  public async runsATeammatesSendInANewGroupWhenTheChatsGroupEndsDuringItsModeCheck(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const team = await SendPlannerTests.teamAsync(host, "Alice", "Bob");
    const alice = Listed.at(team, 0);
    const bob = Listed.at(team, 1);
    const providerId = (await host.providerOfAsync()).id;
    host.adapter.modeIds = ["default", "bypass"];
    host.adapter.asksBeforeEditsModes = ["default"];
    host.adapter.unrestrictedModes = ["bypass"];
    const turns = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    const check = Promise.withResolvers<void>();
    host.adapter.holdTurn = t => turns[host.adapter.requests.indexOf(t)]?.promise ?? Promise.resolve();
    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice check the build", null, null, [], [alice.id]));
    await host.adapter.requested(1);
    const started = await host.engine.sendAsync(new MessageSendParams(second.id, "@Bob start", null, null, [], [bob.id]));
    await host.adapter.requested(2);
    host.adapter.listModelsHold = check.promise;
    const token = SenderEnvironment.read(Listed.at(host.adapter.requests, 0).environment);
    const crossed = host.engine.sendAsync(new MessageSendParams(second.id, "Check the build", new RequestedSettings("fake", null, null, null, "default"),
      providerId, [], [], null, token));

    Listed.at(turns, 1).resolve();
    await host.until("one run left", () => host.engine.activeRunCount === 1);
    check.resolve();
    const result = await crossed;
    Listed.at(turns, 0).resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(MessageStatus.Completed, (await SendPlannerTests.messageAsync(host, Listed.at(started.replies, 0).id)).status);
    Assert.areEqual(MessageStatus.Completed, (await SendPlannerTests.messageAsync(host, Listed.at(result.replies, 0).id)).status);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual(0, host.engine.activeRunCount);
  }

  @TestMethod
  public async queuesATeammatesSecondSendBehindItsFirstWhenBothArriveDuringTheirModeChecks(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const alice = Listed.at(await SendPlannerTests.teamAsync(host, "Alice"), 0);
    const providerId = (await host.providerOfAsync()).id;
    host.adapter.modeIds = ["default", "bypass"];
    host.adapter.asksBeforeEditsModes = ["default"];
    host.adapter.unrestrictedModes = ["bypass"];
    const turns = Promise.withResolvers<void>();
    const check = Promise.withResolvers<void>();
    host.adapter.holdTurn = () => turns.promise;
    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice check the build", null, null, [], [alice.id]));
    await host.adapter.requested(1);
    host.adapter.listModelsHold = check.promise;
    const token = SenderEnvironment.read(Listed.at(host.adapter.requests, 0).environment);
    const asking = (text: string): Promise<MessageSendResult> => host.engine.sendAsync(new MessageSendParams(second.id, text,
      new RequestedSettings("fake", null, null, null, "default"), providerId, [], [], null, token));
    const sends = [asking("Check the build"), asking("Check the tests")];

    check.resolve();
    const results = await Promise.all(sends);
    const running = host.engine.activeRunCount;
    turns.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(2, running);
    const builtReply = await SendPlannerTests.messageAsync(host, Listed.at(Listed.at(results, 0).replies, 0).id);
    const testedReply = await SendPlannerTests.messageAsync(host, Listed.at(Listed.at(results, 1).replies, 0).id);
    Assert.areEqual(MessageStatus.Completed, builtReply.status);
    Assert.areEqual(MessageStatus.Completed, testedReply.status);
    const testedStarted = testedReply.startedAt;
    const builtEnded = builtReply.endedAt;
    Assert.isNotNull(testedStarted);
    Assert.isNotNull(builtEnded);
    Assert.isTrue(testedStarted >= builtEnded);
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual(0, host.engine.activeRunCount);
  }

  @TestMethod
  public async refusesTheTokenOfATurnThatFailedOrWasStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const team = await SendPlannerTests.teamAsync(host, "Alice", "Bob");
    const alice = Listed.at(team, 0);
    const bob = Listed.at(team, 1);
    const ended: ServiceException[] = [];
    const endTurn = async (end: () => Promise<unknown>): Promise<void> => {
      await end();
      await host.engine.waitForIdle();
      ended.push(await Assert.throwsAsync(() => host.engine.sendAsync(SendPlannerTests.from(host, first.id, "@Bob hi", [bob])), ServiceException));
    };

    host.adapter.failWith = new Error("thrown");
    await endTurn(() => host.engine.sendAsync(new MessageSendParams(first.id, "@Alice one", null, null, [], [alice.id])));
    host.adapter.failWith = null;
    host.adapter.outcome = TurnOutcome.Failed;
    await endTurn(() => host.engine.sendAsync(new MessageSendParams(first.id, "@Alice two", null, null, [], [alice.id])));
    host.adapter.outcome = TurnOutcome.Completed;
    host.adapter.holdUntilAbort = true;
    await endTurn(async () => {
      const sent = await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice three", null, null, [], [alice.id]));
      await host.adapter.requested(3);
      await host.engine.cancelAsync(new MessageIdParams(Listed.at(sent.replies, 0).id));
    });

    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual(3, new Set(host.adapter.requests.map(t => SenderEnvironment.read(t.environment))).size);
    Assert.areEqual([ErrorCode.Unauthorized, ErrorCode.Unauthorized, ErrorCode.Unauthorized].join(","), ended.map(t => t.info.name).join(","));
    Assert.areEqual([MessageStatus.Failed, MessageStatus.Failed, MessageStatus.Cancelled].join(","),
      (await SendPlannerTests.chatAsync(host, first.id)).filter(t => t.author === MessageAuthor.Provider).map(t => t.status).join(","));
  }

  @TestMethod
  public async stopsALoopOfMessagesBetweenTwoChatsAtTheHandOffLimit(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, () => 2);
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const team = await SendPlannerTests.teamAsync(host, "Alice", "Bob");
    const alice = Listed.at(team, 0);
    const bob = Listed.at(team, 1);
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length > 5)
        return;
      const fromFirst = host.adapter.requests.length % 2 === 1;
      crossed.push(host.engine.sendAsync(fromFirst ? SendPlannerTests.from(host, second.id, "@Bob again", [bob])
        : SendPlannerTests.from(host, first.id, "@Alice again", [alice])));
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    for (let index = 0; index < 3; index++) {
      await host.until("the next crossed send", () => crossed.length > index, host.runs());
      await crossed[index];
      await host.engine.waitForIdle();
    }

    Assert.areEqual(3, crossed.length);
    Assert.areEqual(3, host.adapter.requests.length);
    const sends = await Promise.all(crossed);
    Assert.areEqual("1,1,0", sends.map(t => t.replies.length).join(","));
    const stopped = await SendPlannerTests.messageAsync(host, Listed.at(sends, 2).sent.id);
    const note = Listed.at(stopped.details, 1);
    Assert.areEqual(alice.id, stopped.sender?.teammateId);
    Assert.areEqual(DetailKind.Note, note.kind);
    Assert.areEqual("The chain stopped after 2 hand-offs. You can change this limit in Settings › TeamRun. Mention a teammate to go on.", note.text);
    Assert.areEqual(JSON.stringify({ source: "handOff" }), JSON.stringify(note.payload));
    Assert.areEqual(0, host.engine.activeRunCount);
  }

  @TestMethod
  public async letsAnUnlimitedLoopOfMessagesBetweenTwoChatsRunPastAHundredHandOffsAndStopsItAtTheTurnLimit(): Promise<void> {
    await using host = await CoreHost.createAsync(false, false, undefined, () => Number.POSITIVE_INFINITY, undefined, null, true, undefined, undefined, () => 102);
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const [alice, bob] = await SendPlannerTests.teamAsync(host, "Alice", "Bob");
    Assert.isDefined(alice);
    Assert.isDefined(bob);
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      const fromFirst = host.adapter.requests.length % 2 === 1;
      crossed.push(host.engine.sendAsync(fromFirst ? SendPlannerTests.from(host, second.id, "@Bob again", [bob])
        : SendPlannerTests.from(host, first.id, "@Alice again", [alice])));
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    for (let index = 0; index < 102; index++) {
      await host.until("the next crossed send", () => crossed.length > index, host.runs());
      await crossed[index];
      await host.engine.waitForIdle();
    }

    Assert.areEqual(102, crossed.length);
    Assert.areEqual(102, host.adapter.requests.length);
    const sends = await Promise.all(crossed);
    Assert.areEqual(`${"1,".repeat(101)}0`, sends.map(t => t.replies.length).join(","));
    const last = sends.at(-1);
    Assert.isDefined(last);
    const stopped = await host.messages.findAsync(last.sent.id);
    Assert.isNotNull(stopped);
    Assert.areEqual(`${DetailKind.Note} The chain stopped after 102 turns since your message. You can change this limit in Settings › TeamRun. Mention a teammate to go on.`,
      stopped.details.slice(1, 2).map(t => `${t.kind} ${t.text}`).join());
    Assert.areEqual(0, host.engine.activeRunCount);
  }

  @TestMethod
  public async startsNoOneInEitherChatWhenEachReplyNamesTheTeammateOfTheOtherChatInPassing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const team = await SendPlannerTests.teamAsync(host, "Alice", "Bob");
    const alice = Listed.at(team, 0);
    const bob = Listed.at(team, 1);
    host.adapter.turnTexts = [["I sent its teammate, @Bob, a message."], ["Done, as @Alice asked."]];
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1 && crossed.length === 0)
        crossed.push(host.engine.sendAsync(SendPlannerTests.from(host, second.id, "@Bob what changed?", [bob])));
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    await crossed[0];
    await host.engine.waitForIdle();

    Assert.areEqual(2, host.adapter.requests.length);
    const [, reported, ...firstRest] = await SendPlannerTests.chatAsync(host, first.id);
    Assert.isDefined(reported);
    Assert.areEqual(bob.id, reported.mentions.map(t => t.teammateId).join(","));
    Assert.areEqual(0, firstRest.length);
    Assert.isNull(await host.chats.findMemberAsync(new ChatMemberParams(first.id, bob.id)));
    const [, answered, ...secondRest] = await SendPlannerTests.chatAsync(host, second.id);
    Assert.isDefined(answered);
    Assert.areEqual(alice.id, answered.mentions.map(t => t.teammateId).join(","));
    Assert.areEqual(0, secondRest.length);
    Assert.isNull(await host.chats.findMemberAsync(new ChatMemberParams(second.id, alice.id)));
    Assert.isFalse([reported, answered].some(t => t.details.some(detail => detail.kind === DetailKind.Note)));
  }

  @TestMethod
  public async startsNoOtherTeammateWhenAReplyAddressesTheOneItsTurnSentToOrTheOneWhoseMessageItAnswers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const team = await SendPlannerTests.teamAsync(host, "Alice", "Bob");
    const alice = Listed.at(team, 0);
    const bob = Listed.at(team, 1);
    host.adapter.turnTexts = [["Sent.\n@Bob has the request now."], ["@Alice, done."]];
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = () => {
      if (host.adapter.requests.length === 1 && crossed.length === 0)
        crossed.push(host.engine.sendAsync(SendPlannerTests.from(host, second.id, "@Bob what changed?", [bob])));
      return crossed[0];
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    await crossed[0];
    await host.adapter.requested(3);
    await host.engine.waitForIdle();

    Assert.areEqual(3, host.adapter.requests.length);
    const [, reported, ...firstRest] = await SendPlannerTests.chatAsync(host, first.id);
    Assert.isDefined(reported);
    Assert.areEqual(bob.id, reported.mentions.map(t => t.teammateId).join(","));
    Assert.areEqual(alice.id, (await SendPlannerTests.messageAsync(host, (await Listed.at(crossed, 0)).sent.id)).sender?.teammateId);
    Assert.areEqual(0, firstRest.length);
    Assert.isNull(await host.chats.findMemberAsync(new ChatMemberParams(first.id, bob.id)));
    const [, answered, ...secondRest] = await SendPlannerTests.chatAsync(host, second.id);
    Assert.isDefined(answered);
    Assert.areEqual(alice.id, answered.mentions.map(t => t.teammateId).join(","));
    Assert.areEqual(JSON.stringify([null, bob.id]), JSON.stringify(secondRest.map(t => t.teammateId)));
    Assert.areEqual(Resources.unreachedNote, secondRest[1]?.details[0]?.text);
    Assert.isNull(await host.chats.findMemberAsync(new ChatMemberParams(second.id, alice.id)));
  }

  @TestMethod
  public async tellsATeammateThatAnAnswerToAnotherChatHandsWorkToThatTheMessageWasSentToTheAnswererAndWhatTheHandOffAsks(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Fixes");
    const team = await SendPlannerTests.teamAsync(host, "Alice", "Bob", "Carol");
    const alice = Listed.at(team, 0);
    const bob = Listed.at(team, 1);
    host.adapter.turnTexts = [["Asked."], ["The login fix is in.\n@Carol please check it."], ["Checked."]];
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1 && crossed.length === 0)
        crossed.push(host.engine.sendAsync(SendPlannerTests.from(host, second.id, "@Bob what changed?", [bob])));
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    await crossed[0];
    await host.engine.waitForIdle();

    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual([
      "You are @Carol, a teammate in this TeamRun chat. What was said before:",
      `From @Alice in chat "Release plan" (${first.id}) to @Bob: @Bob what changed?`,
      "@Bob: The login fix is in.\n@Carol please check it.",
      "@Bob hands off to you:",
      "@Carol please check it."
    ].join("\n\n"), Listed.at(host.adapter.requests, 2).prompt);
  }

  @TestMethod
  public async startsATeammateThatAMessageFromAnotherChatAndAHandOffFromAnAnswerToItBothAddressOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project, "Release plan");
    const second = await host.createChatAsync(project, "Fixes");
    const team = await SendPlannerTests.teamAsync(host, "Alice", "Bob", "Carol");
    const alice = Listed.at(team, 0);
    const bob = Listed.at(team, 1);
    const carol = Listed.at(team, 2);
    host.adapter.turnTexts = [["Asked."], ["The login fix is in.\n@Carol please check it."], ["Checked."]];
    const crossed: Promise<MessageSendResult>[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1 && crossed.length === 0)
        crossed.push(host.engine.sendAsync(SendPlannerTests.from(host, second.id, "@Bob @Carol what changed?", [bob, carol])));
      await Promise.allSettled(crossed);
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask Bob and Carol", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    await crossed[0];
    await host.engine.waitForIdle();

    Assert.areEqual("Bob,Carol", (await SendPlannerTests.chatAsync(host, second.id)).slice(1).map(t => t.teammateName).join(","));
    Assert.areEqual(3, host.adapter.requests.length);
    Assert.areEqual([
      "You are @Carol, a teammate in this TeamRun chat. What was said before:",
      `From @Alice in chat "Release plan" (${first.id}): @Bob @Carol what changed?`,
      "@Bob: The login fix is in.\n@Carol please check it.",
      "@Bob hands off to you:",
      "@Carol please check it."
    ].join("\n\n"), Listed.at(host.adapter.requests, 2).prompt);
  }

  @TestMethod
  public async checksTheMentionedIdsAgainstTokensAndEveryTeammatesName(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const chatGpt = await host.teammates.createAsync(new TeammateCreateParams("Chat GPT", null, provider.id, Harness.Provider, null, null));
    await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    host.adapter.turnTexts = [["From the token"], ["From the first word"]];

    const byToken = await host.engine.sendAsync(new MessageSendParams(chat.id, `${MentionToken.format(chatGpt.id, "Chat")} look`, null, null, [], [chatGpt.id]));
    await host.engine.waitForIdle();
    Assert.areEqual(chatGpt.id, Listed.at(byToken.replies, 0).teammateId);
    Assert.areEqual("Chat GPT", (await SendPlannerTests.messageAsync(host, byToken.sent.id)).mentions.map(t => t.name).join(","));
    Assert.isTrue(Listed.at(host.adapter.requests, 0).prompt.includes("@Chat GPT look"));

    const byFirstWord = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Chat again", null, null, [], [chatGpt.id]));
    await host.engine.waitForIdle();
    Assert.areEqual(chatGpt.id, Listed.at(byFirstWord.replies, 0).teammateId);
    await Assert.throwsAsync(() => host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob too", null, null, [], [], chatGpt.id)),
      ServiceException);
    await Assert.throwsAsync(() => host.engine.sendAsync(new MessageSendParams(chat.id, `${MentionToken.format(chatGpt.id, "Chat")} @Bob`, null, null, [],
      [chatGpt.id])), ServiceException);
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async storesZeroReplyMessagesForUnavailableMentionsAndRejectsStaleSelections(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    await Assert.throwsAsync(() => host.engine.sendAsync(new MessageSendParams(chat.id, "go", null, null, [], [], alice.id)), ServiceException);
    await Assert.throwsAsync(() => host.engine.sendAsync(new MessageSendParams(chat.id, "@missing", null, null, [], ["missing"])), ServiceException);
    await Assert.throwsAsync(() => host.engine.sendAsync(new MessageSendParams(chat.id, "stale name", null, null, [], [alice.id])), ServiceException);
    host.adapter.signInCheck = new SignInCheck(AuthStatus.LoggedOut, null, null, null);
    host.adapter.signedIn = false;
    await host.providers.checkAsync(new ProviderIdParams(provider.id));
    await Assert.throwsAsync(() => host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id])), ServiceException);
    Assert.areEqual(0, (await host.messages.listAsync(new MessageListParams(chat.id, null))).length);
    await host.providers.deleteAsync(new ProviderIdParams(provider.id));
    const missing = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice retry", null, null, [], [alice.id]));
    Assert.areEqual(0, missing.replies.length);
    Assert.areEqual(alice.id, (await host.messages.findAsync(missing.sent.id))?.mentions[0]?.teammateId);
    await Assert.throwsAsync(() => host.engine.cancelAsync(new MessageIdParams(missing.sent.id)), ServiceException);
    Assert.areEqual(0, host.adapter.requests.length);
    Assert.areEqual(0, host.engine.activeRunCount);
  }

  @TestMethod
  public async refusesASendOnlySignedOutProvidersWouldAnswerAndStoresNothingUntilTheSignIn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const other = await host.createProviderAsync("fake", "Other");
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, other.id, Harness.Provider, null, null));
    const carol = await host.teammates.createAsync(new TeammateCreateParams("Carol", null, provider.id, Harness.Provider, null, null));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    const signedIn = host.adapter.signInCheck;
    host.adapter.signInCheck = new SignInCheck(AuthStatus.LoggedOut, null, null, null);
    host.adapter.signedIn = false;
    await host.providers.checkAsync(new ProviderIdParams(provider.id));
    const direct = new RequestedSettings("fake", null, null);
    const refusal = (params: MessageSendParams): Promise<ServiceException> => Assert.throwsAsync(() => host.engine.sendAsync(params), ServiceException);

    const mentioned = await refusal(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    const responder = await refusal(new MessageSendParams(chat.id, "go", null, null, [], [], alice.id));
    const chosen = await refusal(new MessageSendParams(chat.id, "go", direct, provider.id));
    const stored = (await host.messages.listAsync(new MessageListParams(chat.id, null))).length;
    const mixed = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob @Alice @Carol go", null, null, [], [bob.id, alice.id, carol.id]));
    await host.engine.waitForIdle();
    host.adapter.signInCheck = signedIn;
    await host.providers.checkAsync(new ProviderIdParams(provider.id));
    const sent = await host.engine.sendAsync(new MessageSendParams(chat.id, "go", direct, provider.id));
    await host.engine.waitForIdle();

    const expected = JSON.stringify([ErrorCode.Unavailable, Resources.formatProviderNotSignedIn(host.adapter.descriptor.displayName), [provider.id]]);
    for (const refused of [mentioned, responder, chosen])
      Assert.areEqual(expected, JSON.stringify([refused.info.name, refused.info.message, refused.info.arguments]));
    Assert.areEqual(0, stored);
    Assert.areEqual(bob.id, mixed.replies.map(t => t.teammateId).join());
    Assert.areEqual(1, sent.replies.length);
  }

  @TestMethod
  @TestData("signed in")
  @TestData("unknown")
  @TestData("failed")
  public async sendsToAProviderMarkedSignedOutWhenItsModelListDoesntSayTheSame(answer: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    host.adapter.signInCheck = new SignInCheck(AuthStatus.LoggedOut, null, null, null);
    await host.providers.checkAsync(new ProviderIdParams(provider.id));
    host.adapter.signedIn = answer === "unknown" ? null : true;
    if (answer === "failed")
      host.adapter.listModelsFailure = new Error("The fixture lists nothing.");

    const mentioned = await host.engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const chosen = await host.engine.sendAsync(new MessageSendParams(chat.id, "go", new RequestedSettings("fake", null, null), provider.id));
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([[alice.id], [null]]), JSON.stringify([mentioned, chosen].map(t => t.replies.map(u => u.teammateId))));
  }

  @TestMethod
  public async refusesASendToADisabledProviderAndStoresNothingUntilItIsEnabled(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const other = await host.createProviderAsync("fake", "Other");
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, other.id, Harness.Provider, null, null));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(provider.id, false));
    const direct = new RequestedSettings("fake", null, null);
    const refusal = (params: MessageSendParams): Promise<ServiceException> => Assert.throwsAsync(() => host.engine.sendAsync(params), ServiceException);

    const mentioned = await refusal(new MessageSendParams(chat.id, "@Bob @Alice go", null, null, [], [bob.id, alice.id]));
    const responder = await refusal(new MessageSendParams(chat.id, "go", null, null, [], [], alice.id));
    const chosen = await refusal(new MessageSendParams(chat.id, "go", direct, provider.id));

    Assert.areEqual("@Alice can't reply while its provider \"Work\" is disabled. Enable the provider, or give @Alice another one.", mentioned.info.message);
    Assert.areEqual(JSON.stringify([alice.id, provider.id]), JSON.stringify(mentioned.info.arguments));
    Assert.areEqual(Resources.formatTeammateProviderDisabled("Alice", "Work"), responder.info.message);
    Assert.areEqual(Resources.formatProviderDisabled("Work"), chosen.info.message);
    Assert.areEqual([ErrorCode.Unavailable, ErrorCode.Unavailable, ErrorCode.Unavailable].join(), [mentioned, responder, chosen].map(t => t.info.name).join());
    Assert.areEqual(0, (await host.messages.listAsync(new MessageListParams(chat.id, null))).length);
    Assert.areEqual(0, (await host.chats.listMembersAsync(new ChatIdParams(chat.id))).filter(t => t.teammateId === bob.id).length);
    Assert.areEqual(1, (await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob go", null, null, [], [bob.id]))).replies.length);
    await host.engine.waitForIdle();
    await host.providers.setEnabledAsync(new ProviderEnabledParams(provider.id, true));
    Assert.areEqual(1, (await host.engine.sendAsync(new MessageSendParams(chat.id, "go", direct, provider.id))).replies.length);
    await host.engine.waitForIdle();
    Assert.areEqual(2, host.adapter.requests.length);
  }

  @TestMethod
  public async refusesATeammatesSendNamingADisabledProviderAndASendWithoutAProviderWhoseUsualProviderIsDisabled(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const project = await host.openProjectAsync();
    const first = await host.createChatAsync(project);
    const second = await host.createChatAsync(project);
    const provider = await host.createProviderAsync();
    const off = await host.createProviderAsync("fake", "Off");
    const usual = new FakeProviderAdapter("usual", false, false, join(host.directory.path, "profiles", "Home"));
    host.registry.register(usual);
    const home = await host.createProviderAsync("usual", "Home");
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, null, null));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(off.id, false));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(home.id, false));
    const asUsual = new RequestedSettings("usual", null, null);
    const refusals: Promise<ServiceException>[] = [];
    host.adapter.afterDetails = () => {
      if (host.adapter.requests.length !== 1 || refusals.length > 0)
        return;
      const token = SenderEnvironment.read(Listed.at(host.adapter.requests, 0).environment);
      for (const [settings, providerId] of [[new RequestedSettings("fake", null, null), off.id], [asUsual, null]] as const)
        refusals.push(Assert.throwsAsync(() => host.engine.sendAsync(new MessageSendParams(second.id, "Check it", settings, providerId, [], [], null, token)), ServiceException));
    };

    await host.engine.sendAsync(new MessageSendParams(first.id, "@Alice ask", null, null, [], [alice.id]));
    await host.engine.waitForIdle();
    const refused = await Promise.all(refusals);
    const named = Listed.at(refused, 0);
    const unnamed = Listed.at(refused, 1);
    const person = await Assert.throwsAsync(() => host.engine.sendAsync(new MessageSendParams(second.id, "go", asUsual, home.id)), ServiceException);

    Assert.areEqual(Resources.formatProviderDisabled("Off"), named.info.message);
    Assert.areEqual(Resources.formatProviderDisabled("Home"), unnamed.info.message);
    Assert.areEqual(Resources.formatProviderDisabled("Home"), person.info.message);
    Assert.areEqual([off.id, home.id, home.id].join(), [named, unnamed, person].map(t => t.info.arguments.join()).join());
    Assert.areEqual([ErrorCode.Unavailable, ErrorCode.Unavailable, ErrorCode.Unavailable].join(), [named, unnamed, person].map(t => t.info.name).join());
    Assert.areEqual(0, (await host.messages.listAsync(new MessageListParams(second.id, null))).length);
    Assert.areEqual(0, usual.requests.length);
    await host.providers.setEnabledAsync(new ProviderEnabledParams(home.id, true));
    Assert.areEqual(1, (await host.engine.sendAsync(new MessageSendParams(second.id, "go", asUsual, home.id))).replies.length);
    await host.engine.waitForIdle();
    Assert.areEqual(1, usual.requests.length);
  }

  @TestMethod
  public async sendsAnAtNameInAnOrganizationChatAsTextAndOnlyItsTeammateAnswers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const builder = await SendPlannerTests.placedTeammateAsync(host, "Builder");
    const reviewer = await SendPlannerTests.placedTeammateAsync(host, "Reviewer");
    const chat = await SendPlannerTests.organizationChatAsync(host, builder);

    await host.engine.sendAsync(new MessageSendParams(chat.id, "When you're done, hand your change to @Reviewer.", null, null, [], [], builder.id));
    await host.engine.waitForIdle();
    const messages = await host.messages.listAsync(new MessageListParams(chat.id, null));

    Assert.areEqual(1, host.adapter.requests.length);
    Assert.areEqual(builder.id, messages.filter(t => t.author === MessageAuthor.Provider).map(t => t.teammateId).join(","));
    Assert.areEqual("When you're done, hand your change to @Reviewer.:", messages.filter(t => t.author === MessageAuthor.User)
      .map(t => `${t.details[0]?.text}:${t.mentions.map(u => u.teammateId).join(",")}`).join("|"));
    Assert.isFalse(messages.some(t => t.teammateId === reviewer.id));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async startsOnlyAnOrganizationChatsTeammateForAMessageFromAnotherChatThatAddressesOthers(fromDefault: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const lead = await SendPlannerTests.placedTeammateAsync(host, "Alice");
    const builder = await SendPlannerTests.placedTeammateAsync(host, "Builder");
    const reviewer = await SendPlannerTests.placedTeammateAsync(host, "Reviewer");
    const first = await host.createChatAsync(await host.openProjectAsync());
    const target = await SendPlannerTests.organizationChatAsync(host, builder);
    const asked: string[] = [];
    const sent: MessageSendResult[] = [];
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length !== 1)
        return;
      const params = SendPlannerTests.from(host, target.id, "@Reviewer please check the login fix.", [reviewer]);
      asked.push(String((await host.engine.describeSendAsync(params))?.starts));
      sent.push(await host.engine.sendAsync(params));
    };

    await host.engine.sendAsync(fromDefault
      ? new MessageSendParams(first.id, "Ask for a check", new RequestedSettings("fake", null, null, null, "bypass"), (await host.providerOfAsync()).id)
      : new MessageSendParams(first.id, "@Alice ask for a check", null, null, [], [lead.id]));
    await host.engine.waitForIdle();
    const result = Listed.at(sent, 0);
    const replies = (await SendPlannerTests.chatAsync(host, target.id)).filter(t => t.author === MessageAuthor.Provider);

    Assert.areEqual("Builder", asked.join(","));
    Assert.areEqual(builder.id, replies.map(t => t.teammateId ?? "default").join(","));
    Assert.areEqual(reviewer.id, result.sent.mentions.map(t => t.teammateId).join(","));
    Assert.isNull(await host.chats.findMemberAsync(new ChatMemberParams(target.id, reviewer.id)));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async startsOnlyAnOrganizationChatsTeammateWhoeverThePersonsMessageOrTheCommandLineAsksFor(commandLine: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const builder = await SendPlannerTests.placedTeammateAsync(host, "Builder");
    const reviewer = await SendPlannerTests.placedTeammateAsync(host, "Reviewer");
    const chat = await host.createChatAsync();
    host.adapter.modeIds = ["plan"];
    host.adapter.readOnlyModes = ["plan"];
    await EarlierOrganizationChat.takeAsync(host, chat, builder, reviewer);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, builder.id, "plan"));
    const settings = new RequestedSettings("fake", null, null);
    const providerId = (await host.providerOfAsync()).id;

    for (const params of [new MessageSendParams(chat.id, "@Reviewer look", null, null, [], [reviewer.id]), new MessageSendParams(chat.id, "Look", null, null, [], [], reviewer.id),
      new MessageSendParams(chat.id, "Look", settings, providerId)]) {
      await host.engine.sendAsync(params, undefined, commandLine);
      await host.engine.waitForIdle();
    }
    const replies = (await SendPlannerTests.chatAsync(host, chat.id)).filter(t => t.author === MessageAuthor.Provider);

    Assert.areEqual([builder.id, builder.id, builder.id].join(","), replies.map(t => t.teammateId ?? "default").join(","));
  }

  @TestMethod
  public async bringsAnOrganizationChatsTeammateBackForThePersonsMessageOnceItWasTakenOut(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const builder = await SendPlannerTests.placedTeammateAsync(host, "Builder");
    const chat = await SendPlannerTests.organizationChatAsync(host, builder);
    await host.chats.removeMemberAsync(new ChatMemberParams(chat.id, builder.id));

    const result = await host.engine.sendAsync(new MessageSendParams(chat.id, "Go on", new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
    await host.engine.waitForIdle();

    Assert.areEqual(builder.id, result.replies.map(t => t.teammateId).join(","));
    Assert.isNotNull(await host.chats.findMemberAsync(new ChatMemberParams(chat.id, builder.id)));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async bringsOnlyAnOrganizationChatsTeammateBackWhenItsWorkThereEndsOnceItWasTakenOut(isOwn: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const builder = await SendPlannerTests.placedTeammateAsync(host, "Builder");
    const chat = isOwn ? await SendPlannerTests.organizationChatAsync(host, builder) : await host.createChatAsync();
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        await host.engine.startCommandAsync(new CommandStartParams(SenderEnvironment.read(Listed.at(host.adapter.requests, 0).environment) ?? String.empty,
          "npm test", "Run the tests"));
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Builder run the tests", null, null, [], [builder.id]));
    let told = 0;
    host.events.subscribe({ onEvent: event => {
      if (event.name === EventName.StateInvalidated)
        told++;
      ChangeSignal.notify();
    } });
    await host.until("the first reply", async () => (await SendPlannerTests.chatAsync(host, chat.id))
      .some(t => t.author === MessageAuthor.Provider && t.status === MessageStatus.Completed));
    await host.chats.removeMemberAsync(new ChatMemberParams(chat.id, builder.id));
    const before = told;

    Listed.at(host.commands.started, 0).end(0);
    await host.until("the wake", async () => (await SendPlannerTests.chatAsync(host, chat.id)).filter(t => t.author === MessageAuthor.User).length === 2);
    await host.engine.waitForIdle();
    const replies = (await SendPlannerTests.chatAsync(host, chat.id)).filter(t => t.author === MessageAuthor.Provider);

    Assert.areEqual((isOwn ? [builder.id, builder.id] : [builder.id]).join(","), replies.map(t => t.teammateId ?? "default").join(","));
    Assert.areEqual(isOwn, !Object.isNull(await host.chats.findMemberAsync(new ChatMemberParams(chat.id, builder.id))));
    Assert.areEqual(isOwn ? 1 : 0, told - before);
  }

  @TestMethod
  public async givesTheAnswerToEveryFlagOfAnEarlierOrganizationChatToItsTeammateAndTakesTheFlagsAway(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const builder = await SendPlannerTests.placedTeammateAsync(host, "Builder");
    const reviewer = await SendPlannerTests.placedTeammateAsync(host, "Reviewer");
    const chat = await host.createChatAsync();
    const settings = new RequestedSettings("fake", null, null);
    const providerId = (await host.providerOfAsync()).id;
    const asked = await host.engine.sendAsync(new MessageSendParams(chat.id, "Which name?", settings, providerId));
    await host.engine.waitForIdle();
    await host.context.database.connection.runInTransactionAsync(async transaction => {
      for (const flag of [new PersonFlag("f1", chat.id, null, asked.sent.id, 0, "Which name?", asked.sent.createdAt),
        new PersonFlag("f2", chat.id, reviewer.id, asked.sent.id, 0, "Which name?", asked.sent.createdAt)])
        await host.context.personFlags.addAsync(flag, transaction);
    });
    await EarlierOrganizationChat.takeAsync(host, chat, builder, reviewer);

    const result = await host.engine.sendAsync(new MessageSendParams(chat.id, "The first", settings, providerId, [], [], null, null, false, ["f1", "f2"]));
    await host.engine.waitForIdle();

    Assert.areEqual(builder.id, result.replies.map(t => t.teammateId ?? "default").join(","));
    Assert.areEqual(0, (await host.context.personFlags.ofChatAsync(chat.id)).flags.length);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async wakesAnOrganizationChatsTeammateWhenTheWorkOfAnotherThatStartedItThereEarlierEnds(byDefault: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const builder = await SendPlannerTests.placedTeammateAsync(host, "Builder");
    const reviewer = await SendPlannerTests.placedTeammateAsync(host, "Reviewer");
    const chat = await host.createChatAsync();
    host.adapter.afterDetails = async () => {
      if (host.adapter.requests.length === 1)
        await host.engine.startCommandAsync(new CommandStartParams(SenderEnvironment.read(Listed.at(host.adapter.requests, 0).environment) ?? String.empty,
          "npm test", "Run the tests"));
    };
    await host.engine.sendAsync(byDefault
      ? new MessageSendParams(chat.id, "Run the tests", new RequestedSettings("fake", null, null, null, "bypass"), (await host.providerOfAsync()).id)
      : new MessageSendParams(chat.id, "@Reviewer run the tests", null, null, [], [reviewer.id]));
    host.events.subscribe({ onEvent: () => ChangeSignal.notify() });
    await host.until("the first reply", async () => (await SendPlannerTests.chatAsync(host, chat.id))
      .some(t => t.author === MessageAuthor.Provider && t.status === MessageStatus.Completed));
    await EarlierOrganizationChat.takeAsync(host, chat, builder);

    Listed.at(host.commands.started, 0).end(0);
    await host.adapter.requested(2);
    await host.engine.waitForIdle();
    const replies = (await SendPlannerTests.chatAsync(host, chat.id)).filter(t => t.author === MessageAuthor.Provider);

    Assert.areEqual([byDefault ? "default" : reviewer.id, builder.id].join(","), replies.map(t => t.teammateId ?? "default").join(","));
  }

  @TestMethod
  public async keepsRefusingAnUnmentionedAtNameInAnOrdinaryChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    await SendPlannerTests.placedTeammateAsync(host, "Reviewer");
    const chat = await host.createChatAsync();

    const refused = await host.engine.sendAsync(new MessageSendParams(chat.id, "Hand it to @Reviewer.", new RequestedSettings("fake", null, null),
      (await host.providerOfAsync()).id)).then(() => null, (error: unknown) => error);
    await host.engine.waitForIdle();
    const described = refused instanceof ServiceException ? `${refused.info.name}:${refused.message}` : String(refused);

    Assert.areEqual(`${ErrorCode.Conflict}:${Resources.mentionsChanged}`, described);
    Assert.areEqual(0, host.adapter.requests.length);
  }

  private static from(host: CoreHost, targetId: string, text: string, mentioned: readonly Teammate[]): MessageSendParams {
    const token = SenderEnvironment.read(host.adapter.requests.at(-1)?.environment ?? {});
    return new MessageSendParams(targetId, text, null, null, [], mentioned.map(t => t.id), null, token);
  }

  private static async teamAsync(host: CoreHost, ...names: string[]): Promise<Teammate[]> {
    const provider = await host.createProviderAsync();
    const team: Teammate[] = [];
    for (const name of names)
      team.push(await host.teammates.createAsync(new TeammateCreateParams(name, `${name}'s role`, provider.id, Harness.Provider, null, null)));
    return team;
  }

  private static async messageAsync(host: CoreHost, messageId: string): Promise<Message> {
    const message = await host.messages.findAsync(messageId);
    Assert.isNotNull(message);
    return message;
  }

  private static chatAsync(host: CoreHost, chatId: string): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(chatId, null));
  }

  private static async placedTeammateAsync(host: CoreHost, name: string): Promise<Teammate> {
    const teammate = await host.teammates.createAsync(new TeammateCreateParams(name, null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    await host.organization.placeAsync(new TeammatePlaceParams(Resources.defaultOrganizationId, teammate.id, OrganizationParent.person, 0));
    return teammate;
  }

  private static async organizationChatAsync(host: CoreHost, teammate: Teammate): Promise<Chat> {
    return await host.engine.openOrganizationChatAsync(new OrganizationChat(Resources.defaultOrganizationId, teammate.id));
  }
}
