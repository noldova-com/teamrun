/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources, UsageLimit } from "@noldova/teamrun.core";
import {
  type Chat, type ChatMember, ChatListParams, ChatReplySettings, ChatMemberModeParams, ChatMemberParams, ChatMemberSettings, ChatMemberSettingsParams,
  ErrorCode, Harness, type Message, MessageAuthor, MessageListParams, MessageSendParams, MethodName, type Provider, ProviderEnabledParams, ProviderIdParams,
  ProviderKind, ProviderListModelsParams, Request, type Teammate, TeammateCreateParams, TeammateFallback, TeammateIdParams, TeammateUpdateParams
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";

class TakeOverCase {
  public readonly sustain: boolean;
  public readonly hasList: boolean;

  public constructor(sustain: boolean, hasList: boolean) {
    this.sustain = sustain;
    this.hasList = hasList;
  }
}

@TestClass
export class MemberProviderTests {
  @TestMethod
  public async answersOnTheProviderChosenInTheChatAndOnItsOwnEverywhereElse(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modelNames = { "fake-large": "Fake Large" };
    const [work, spare] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare")];
    const alice = await MemberProviderTests.teammateAsync(host, "Alice", work);
    const [chat, other] = [await MemberProviderTests.chatWithAsync(host, alice), await MemberProviderTests.chatWithAsync(host, alice)];
    await MemberProviderTests.askAsync(host, chat, alice);

    const moved = await MemberProviderTests.chooseAsync(host, chat, alice, new ChatMemberSettings("fake-large", null, null, spare.id));
    await MemberProviderTests.askAsync(host, chat, alice);
    await MemberProviderTests.askAsync(host, other, alice);
    await MemberProviderTests.chooseAsync(host, chat, alice, new ChatMemberSettings("fake-large", "high", null, spare.id));
    await MemberProviderTests.askAsync(host, chat, alice);
    const back = await MemberProviderTests.chooseAsync(host, chat, alice, null);
    await MemberProviderTests.askAsync(host, chat, alice);

    Assert.isNull(moved.nativeSessionId);
    Assert.areEqual(spare.id, moved.settings?.providerId);
    Assert.isNull(back.settings);
    const own = `${work.id} fake-small medium 1000`;
    Assert.areEqual([own, `${spare.id} fake-large null null`, own, `${spare.id} fake-large high null`, own].join("|"),
      host.adapter.requests.map(t => [t.provider?.id, t.requested.model, t.requested.effort, t.requested.contextWindow].map(String).join(" ")).join("|"));
    Assert.areEqual(work.id, (await host.teammates.findAsync(alice.id))?.providerId);
    Assert.areEqual(["You changed Alice to Spare · Fake provider with Fake Large in this chat.",
      "You set Alice's model Fake Large, effort High for this chat.",
      "You changed Alice back to their own settings in this chat."].join("|"), (await MemberProviderTests.linesAsync(host,
        chat)).map(t => t.details[0]?.text).join("|"));
    const payloads = (await MemberProviderTests.linesAsync(host, chat)).map(t => JSON.stringify(t.details[0]?.payload));
    Assert.areEqual("true,false,false", payloads.map(t => t.endsWith('"provider":"Spare · Fake provider"}')).join(","));
    Assert.areEqual("false,false,true", payloads.map(t => t.endsWith('"settings":null,"provider":null}')).join(","));
  }

  @TestMethod
  public async keepsTheTeammatesModeOnAnotherAccountAndTakesTheClosestOneOnAnotherKind(): Promise<void> {
    await using host = await CoreHost.createAsync();
    MemberProviderTests.giveModes(host.adapter, "look", "ask", "all");
    const cloud = new FakeProviderAdapter("cloud");
    MemberProviderTests.giveModes(cloud, "read", "check", "free");
    host.registry.register(cloud);
    const [work, spare, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare"),
      await host.createProviderAsync("cloud", "Far")];
    const alice = await host.teammates.updateAsync(TeammateUpdateParams.of((await MemberProviderTests.teammateAsync(host, "Alice", work)).id,
      { mode: "look" }, work.id));
    const chat = await MemberProviderTests.chatWithAsync(host, alice);

    const account = await MemberProviderTests.chooseAsync(host, chat, alice, new ChatMemberSettings(null, null, null, spare.id));
    Assert.areEqual("You changed Alice to Spare · Fake provider in this chat.", (await MemberProviderTests.linesAsync(host, chat)).at(-1)?.details[0]?.text);
    const kind = await MemberProviderTests.chooseAsync(host, chat, alice, new ChatMemberSettings(null, null, null, far.id));
    await MemberProviderTests.askAsync(host, chat, alice);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, alice.id, "free"));
    const again = await MemberProviderTests.chooseAsync(host, chat, alice, new ChatMemberSettings(null, null, null, spare.id));
    const back = await MemberProviderTests.chooseAsync(host, chat, alice, null);

    Assert.areEqual("look,read,all,null", [account, kind, again, back].map(t => String(t.mode)).join(","));
    Assert.areEqual("read", cloud.requests.at(-1)?.requested.mode);
  }

  @TestMethod
  public async refusesAnUnknownProviderAModelItDoesNotOfferAndAChangeWhileAReplyRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare")];
    const alice = await MemberProviderTests.teammateAsync(host, "Alice", work);
    const chat = await MemberProviderTests.chatWithAsync(host, alice);

    const missing = await MemberProviderTests.refusalAsync(host, chat, alice, new ChatMemberSettings(null, null, null, "missing"));
    const model = await MemberProviderTests.refusalAsync(host, chat, alice, new ChatMemberSettings("retired", null, null, spare.id));
    const running: ServiceException[] = [];
    host.adapter.holdTurn = async (): Promise<void> => {
      running.push(await MemberProviderTests.refusalAsync(host, chat, alice, new ChatMemberSettings(null, null, null, spare.id)));
    };
    await MemberProviderTests.askAsync(host, chat, alice);
    host.adapter.holdTurn = null;

    Assert.areEqual(`${ErrorCode.NotFound}|${Resources.formatProviderNotFound("missing")}`, `${missing.info.name}|${missing.info.message}`);
    Assert.areEqual(`${ErrorCode.InvalidParams}|${Resources.formatModelNotOffered("Spare", "retired", ["fake-small", "fake-large"])}`,
      `${model.info.name}|${model.info.message}`);
    Assert.areEqual(ErrorCode.Conflict, running[0]?.info.name);
    Assert.isNull((await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id)))?.settings ?? null);
  }

  @TestMethod
  public async keepsTheChatsProviderWhenTheTeammateMovesAndGivesItUpWhenThatProviderIsDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare"),
      await host.createProviderAsync("fake", "Third")];
    const alice = await MemberProviderTests.teammateAsync(host, "Alice", work);
    const [chat, other] = [await MemberProviderTests.chatWithAsync(host, alice), await MemberProviderTests.chatWithAsync(host, alice)];
    await MemberProviderTests.chooseAsync(host, chat, alice, new ChatMemberSettings("fake-large", null, null, spare.id));
    await MemberProviderTests.chooseAsync(host, other, alice, new ChatMemberSettings("fake-large", null));
    await MemberProviderTests.askAsync(host, chat, alice);
    const params = new ChatMemberParams(chat.id, alice.id);
    const before = await host.chats.findMemberAsync(params);

    await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { providerId: third.id }));
    const kept = await host.chats.findMemberAsync(params);
    const own = await host.chats.findMemberAsync(new ChatMemberParams(other.id, alice.id));
    await host.engine.deleteProviderAsync(new ProviderIdParams(spare.id));
    const left = await host.chats.findMemberAsync(params);
    await MemberProviderTests.askAsync(host, chat, alice);

    Assert.isNotNull(before?.nativeSessionId ?? null);
    Assert.areEqual(JSON.stringify(before?.toJson()), JSON.stringify(kept?.toJson()));
    Assert.isNull(own?.settings ?? null);
    Assert.isNull(left?.settings ?? null);
    Assert.isNull(left?.nativeSessionId ?? null);
    Assert.areEqual(third.id, host.adapter.requests.at(-1)?.provider?.id);
    const [line, ...others] = (await MemberProviderTests.linesAsync(host, chat)).slice(1);
    Assert.areEqual("You changed Alice back to their own settings in this chat.", line?.details[0]?.text);
    Assert.isTrue(JSON.stringify(line?.details[0]?.payload).endsWith('"settings":null,"provider":null}'));
    Assert.areEqual(0, others.length);
    Assert.areEqual(1, (await MemberProviderTests.linesAsync(host, other)).length);
  }

  @TestMethod
  public async saysThatTheTeammateGoesBackToTheDefaultModelOfTheChatsProvider(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare")];
    const alice = await MemberProviderTests.teammateAsync(host, "Alice", work);
    const chat = await MemberProviderTests.chatWithAsync(host, alice);
    await MemberProviderTests.chooseAsync(host, chat, alice, new ChatMemberSettings("fake-large", null, null, spare.id));

    const member = await MemberProviderTests.chooseAsync(host, chat, alice, new ChatMemberSettings(null, null, null, spare.id));

    Assert.areEqual(spare.id, member.settings?.providerId);
    Assert.areEqual("You changed Alice to the default model of Spare · Fake provider in this chat.",
      (await MemberProviderTests.linesAsync(host, chat)).at(-1)?.details[0]?.text);
  }

  @TestMethod
  public async refusesAProviderWhoseModesAllAllowMoreUntilThePersonChoosesAModeThatAllowsAsMuch(): Promise<void> {
    await using host = await CoreHost.createAsync();
    MemberProviderTests.giveModes(host.adapter, "look", "ask", "all");
    const cloud = MemberProviderTests.cloudOf(host);
    cloud.modeIds = ["edits"];
    cloud.editsUnaskedModes = ["edits"];
    const [work, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("cloud", "Far")];
    const alice = await MemberProviderTests.withModeAsync(host, await MemberProviderTests.teammateAsync(host, "Alice", work), "look");
    const bob = await MemberProviderTests.teammateAsync(host, "Bob", work);
    const chat = await MemberProviderTests.chatWithAsync(host, alice, bob);
    const there = new ChatMemberSettings(null, null, null, far.id);

    const refused = await MemberProviderTests.refusalAsync(host, chat, alice, there);
    const byDefault = await MemberProviderTests.refusalAsync(host, chat, bob, there);
    const kept = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id));
    const lines = await MemberProviderTests.linesAsync(host, chat);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, alice.id, "all"));
    const moved = await MemberProviderTests.chooseAsync(host, chat, alice, there);

    Assert.areEqual(`${ErrorCode.InvalidParams}|${Resources.formatModeNotKept("Alice", cloud.descriptor.displayName, null)}`,
      `${refused.info.name}|${refused.info.message}`);
    Assert.areEqual(Resources.formatModeNotKept("Bob", cloud.descriptor.displayName, null), byDefault.info.message);
    Assert.isNull(kept?.settings ?? null);
    Assert.areEqual(0, lines.length);
    Assert.areEqual("edits", moved.mode);
  }

  @TestMethod
  public async takesTheProvidersDefaultModeWhenNothingLimitsTheTeammate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = MemberProviderTests.cloudOf(host);
    const [work, gone, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Gone"),
      await host.createProviderAsync("cloud", "Far")];
    const [alice, bob, carol] = [await MemberProviderTests.teammateAsync(host, "Alice", work), await MemberProviderTests.teammateAsync(host, "Bob", gone),
      await MemberProviderTests.withModeAsync(host, await MemberProviderTests.teammateAsync(host, "Carol", gone), "look")];
    const chat = await MemberProviderTests.chatWithAsync(host, alice, bob, carol);
    const there = new ChatMemberSettings(null, null, null, far.id);
    await host.engine.deleteProviderAsync(new ProviderIdParams(gone.id));

    cloud.modeIds = ["edits"];
    cloud.editsUnaskedModes = ["edits"];
    const [unknown, left] = [await MemberProviderTests.chooseAsync(host, chat, alice, there), await MemberProviderTests.chooseAsync(host, chat, bob, there)];
    const refused = await MemberProviderTests.refusalAsync(host, chat, carol, there);
    await MemberProviderTests.chooseAsync(host, chat, alice, null);
    MemberProviderTests.giveModes(host.adapter, "look", "ask", "all");
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, alice.id, "all"));
    cloud.modeIds = [];
    const unlisted = await MemberProviderTests.chooseAsync(host, chat, alice, there);

    Assert.areEqual("null,null,null", [unknown, left, unlisted].map(t => String(t.mode)).join(","));
    Assert.areEqual(Resources.formatModeNotKept("Carol", cloud.descriptor.displayName, null), refused.info.message);
  }

  @TestMethod
  public async keepsAModeThatAllowsLessThanTheTeammatesOwnOnTheWayBack(): Promise<void> {
    await using host = await CoreHost.createAsync();
    MemberProviderTests.giveModes(host.adapter, "look", "ask", "all");
    const cloud = MemberProviderTests.cloudOf(host);
    MemberProviderTests.giveModes(cloud, "read", "check", "free");
    const [work, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("cloud", "Far")];
    const alice = await MemberProviderTests.withModeAsync(host, await MemberProviderTests.teammateAsync(host, "Alice", work), "all");
    const chat = await MemberProviderTests.chatWithAsync(host, alice);

    const untouched = await MemberProviderTests.backWithAsync(host, chat, alice, far, null);
    const stricter = await MemberProviderTests.backWithAsync(host, chat, alice, far, "read");
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, alice.id, null));
    const middle = await MemberProviderTests.backWithAsync(host, chat, alice, far, "check");
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, alice.id, null));
    await MemberProviderTests.chooseAsync(host, chat, alice, new ChatMemberSettings(null, null, null, far.id));
    cloud.modeIds = ["free"];
    await MemberProviderTests.withModeAsync(host, alice, "look");
    const tightened = await MemberProviderTests.chooseAsync(host, chat, alice, null);

    Assert.areEqual("null,look,ask,null", [untouched, stricter, middle, tightened].map(t => String(t.mode)).join(","));
  }

  @TestMethod
  public async keepsAStricterModeWhenTheChatsProviderIsDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    MemberProviderTests.giveModes(host.adapter, "look", "ask", "all");
    const far = await MemberProviderTests.cloudProviderAsync(host);
    const work = await host.createProviderAsync("fake", "Work");
    const alice = await MemberProviderTests.withModeAsync(host, await MemberProviderTests.teammateAsync(host, "Alice", work), "all");
    const chat = await MemberProviderTests.chatWithAsync(host, alice);
    await MemberProviderTests.chooseAsync(host, chat, alice, new ChatMemberSettings(null, null, null, far.id));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, alice.id, "read"));

    await host.engine.deleteProviderAsync(new ProviderIdParams(far.id));

    const left = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id));
    Assert.isNull(left?.settings ?? null);
    Assert.areEqual("look", left?.mode);
  }

  @TestMethod
  public async refusesToDeleteTheChatsProviderWhileTheTeammatesOwnHasNoModeAsStrictAsTheOneThere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["edits", "ask"];
    host.adapter.editsUnaskedModes = ["edits"];
    host.adapter.asksBeforeEditsModes = ["ask"];
    const far = await MemberProviderTests.cloudProviderAsync(host);
    const work = await host.createProviderAsync("fake", "Work");
    const [alice, bob] = [await MemberProviderTests.withModeAsync(host, await MemberProviderTests.teammateAsync(host, "Alice", work), "edits"),
      await MemberProviderTests.withModeAsync(host, await MemberProviderTests.teammateAsync(host, "Bob", work), "edits")];
    const chat = await MemberProviderTests.chatWithAsync(host, bob, alice);
    for (const teammate of [bob, alice])
      await MemberProviderTests.chooseAsync(host, chat, teammate, new ChatMemberSettings(null, null, null, far.id));
    const params = new ChatMemberParams(chat.id, alice.id);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, alice.id, "read"));
    const before = [await host.chats.findMemberAsync(params), await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id))];
    const lines = await MemberProviderTests.linesAsync(host, chat);

    const refused = await Assert.throwsAsync(() => host.engine.deleteProviderAsync(new ProviderIdParams(far.id)), ServiceException);
    const kept = [await host.chats.findMemberAsync(params), await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id))];
    const keptLines = await MemberProviderTests.linesAsync(host, chat);
    const provider = await host.providers.findAsync(far.id);
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, alice.id, "check"));
    await host.engine.deleteProviderAsync(new ProviderIdParams(far.id));

    Assert.areEqual(`${ErrorCode.InvalidParams}|${Resources.formatRemovalModeNotKept(far, "Alice", chat.title, host.adapter.descriptor.displayName)}`,
      `${refused.info.name}|${refused.info.message}`);
    Assert.areEqual(JSON.stringify(before.map(t => t?.toJson())), JSON.stringify(kept.map(t => t?.toJson())));
    Assert.areEqual(lines.length, keptLines.length);
    Assert.areEqual(far.id, provider?.id);
    for (const teammate of [alice, bob])
      Assert.areEqual("ask", (await host.chats.findMemberAsync(new ChatMemberParams(chat.id, teammate.id)))?.mode);
    Assert.isNull(await host.providers.findAsync(far.id));
  }

  @TestMethod
  public async keepsTheChatsProvidersDefaultModeWhenItAllowsLess(): Promise<void> {
    await using host = await CoreHost.createAsync();
    MemberProviderTests.giveModes(host.adapter, "look", "ask", "all");
    const cloud = MemberProviderTests.cloudOf(host);
    MemberProviderTests.giveModes(cloud, "read", "check", "free");
    const [work, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("cloud", "Far")];
    const alice = await MemberProviderTests.withModeAsync(host, await MemberProviderTests.teammateAsync(host, "Alice", work), "all");
    const chat = await MemberProviderTests.chatWithAsync(host, alice);
    const there = new ChatMemberSettings(null, null, null, far.id);
    const follows = new ChatMemberModeParams(chat.id, alice.id, null);

    await MemberProviderTests.chooseAsync(host, chat, alice, there);
    await host.chats.setMemberModeAsync(follows);
    const back = await MemberProviderTests.chooseAsync(host, chat, alice, null);
    await host.chats.setMemberModeAsync(follows);
    await MemberProviderTests.chooseAsync(host, chat, alice, there);
    cloud.modeIds = ["check", "read"];
    const unlisted = await MemberProviderTests.chooseAsync(host, chat, alice, null);
    cloud.modeIds = ["check", "read", "free"];
    await host.chats.setMemberModeAsync(follows);
    await MemberProviderTests.chooseAsync(host, chat, alice, there);
    await host.chats.setMemberModeAsync(follows);
    await host.engine.deleteProviderAsync(new ProviderIdParams(far.id));
    const left = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id));

    Assert.areEqual("ask,null,ask", [back, unlisted, left].map(t => String(t?.mode)).join(","));
  }

  @TestMethod
  public async keepsTheDefaultModeOfAnotherAccountOfTheSameKind(): Promise<void> {
    await using host = await CoreHost.createAsync();
    MemberProviderTests.giveModes(host.adapter, "look", "ask", "all");
    const [work, spare] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare")];
    const alice = await MemberProviderTests.withModeAsync(host, await MemberProviderTests.teammateAsync(host, "Alice", work), "all");
    const chat = await MemberProviderTests.chatWithAsync(host, alice);
    const there = new ChatMemberSettings(null, null, null, spare.id);
    const follows = new ChatMemberModeParams(chat.id, alice.id, null);

    await MemberProviderTests.chooseAsync(host, chat, alice, there);
    await host.chats.setMemberModeAsync(follows);
    const back = await MemberProviderTests.chooseAsync(host, chat, alice, null);
    await MemberProviderTests.chooseAsync(host, chat, alice, there);
    await host.chats.setMemberModeAsync(follows);
    await host.engine.deleteProviderAsync(new ProviderIdParams(spare.id));
    const left = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id));

    Assert.areEqual("ask,ask", [back, left].map(t => String(t?.mode)).join(","));
  }

  @TestMethod
  @TestData(false, true)
  @TestData(true, true)
  @TestData(false, false)
  @TestData(true, false)
  public async keepsTheCheckOfAModeItsProviderHasNotListedYet(isRemoved: boolean, isChosen: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    MemberProviderTests.giveModes(host.adapter, "look", "ask", "all");
    const cloud = MemberProviderTests.learning(MemberProviderTests.cloudOf(host));
    MemberProviderTests.giveModes(cloud, "read", "check", "free");
    const [work, home] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("cloud", "Home")];
    const [far, spare] = [await host.createProviderAsync("cloud", "Far"), await host.createProviderAsync("cloud", "Spare")];
    const [alice, bob, carol] = [await MemberProviderTests.withModeAsync(host, await MemberProviderTests.teammateAsync(host, "Alice", work), "all"),
      await MemberProviderTests.freeAsync(host, "Bob", home, isChosen),
      await MemberProviderTests.freeAsync(host, "Carol", home, isChosen)];
    const chat = await MemberProviderTests.chatWithAsync(host, alice, bob, carol);
    await MemberProviderTests.placeAsync(host, chat, alice, far, "check");
    await MemberProviderTests.placeAsync(host, chat, bob, spare, "check");
    await MemberProviderTests.placeAsync(host, chat, carol, spare, "free");
    cloud.modeIds = [];

    await MemberProviderTests.leaveAsync(host, chat, far, isRemoved, alice);
    await MemberProviderTests.leaveAsync(host, chat, spare, isRemoved, bob, carol);

    Assert.areEqual(isChosen ? "look,check,null" : "look,check,free", await MemberProviderTests.modesAsync(host, chat, alice, bob, carol));
    for (const teammate of [alice, bob, carol])
      Assert.isNull((await host.chats.findMemberAsync(new ChatMemberParams(chat.id, teammate.id)))?.settings ?? null);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async changesNothingWhereNoModeIsAsStrictAsOneItsProviderHasNotListedYet(isRemoved: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask"];
    host.adapter.asksBeforeEditsModes = ["ask"];
    const cloud = MemberProviderTests.learning(MemberProviderTests.cloudOf(host));
    MemberProviderTests.giveModes(cloud, "read", "check", "free");
    const [work, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("cloud", "Far")];
    const alice = await MemberProviderTests.withModeAsync(host, await MemberProviderTests.teammateAsync(host, "Alice", work), "ask");
    const chat = await MemberProviderTests.chatWithAsync(host, alice);
    await MemberProviderTests.placeAsync(host, chat, alice, far, "read");
    const before = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id));
    cloud.modeIds = [];

    const refused = await Assert.throwsAsync(() => MemberProviderTests.leaveAsync(host, chat, far, isRemoved, alice), ServiceException);

    const name = host.adapter.descriptor.displayName;
    Assert.areEqual(isRemoved ? Resources.formatRemovalModeNotKept(far, "Alice", chat.title, name) : Resources.formatModeNotKept("Alice", name, null),
      refused.info.message);
    Assert.areEqual(JSON.stringify(before?.toJson()), JSON.stringify((await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id)))?.toJson()));
    Assert.areEqual(far.id, (await host.providers.findAsync(far.id))?.id);
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async keepsAChatsModeWhereItsKindDoesNotSayWhatItsModesAllow(isRemoved: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = MemberProviderTests.learning(MemberProviderTests.cloudOf(host));
    cloud.modeIds = ["check", "read", "free"];
    const [home, spare] = [await host.createProviderAsync("cloud", "Home"), await host.createProviderAsync("cloud", "Spare")];
    const [alice, bob] = [await MemberProviderTests.freeAsync(host, "Alice", home, true), await MemberProviderTests.freeAsync(host, "Bob", home, true)];
    const chat = await MemberProviderTests.chatWithAsync(host, alice, bob);
    await MemberProviderTests.placeAsync(host, chat, alice, spare, "read");
    await MemberProviderTests.placeAsync(host, chat, bob, spare, "free");

    await MemberProviderTests.leaveAsync(host, chat, spare, isRemoved, alice, bob);

    Assert.areEqual("read,null", await MemberProviderTests.modesAsync(host, chat, alice, bob));
  }

  @TestMethod
  @TestData(false, true)
  @TestData(true, true)
  @TestData(false, false)
  @TestData(true, false)
  public async comparesWithATeammatesModeItsOwnProviderHasNotListedYet(isRemoved: boolean, isChosen: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    MemberProviderTests.giveModes(host.adapter, "look", "ask", "all");
    const cloud = MemberProviderTests.learning(MemberProviderTests.cloudOf(host));
    MemberProviderTests.giveModes(cloud, "read", "check", "free");
    const [home, work] = [await host.createProviderAsync("cloud", "Home"), await host.createProviderAsync("fake", "Work")];
    const alice = await MemberProviderTests.freeAsync(host, "Alice", home, isChosen);
    const [strict, free] = [await MemberProviderTests.chatWithAsync(host, alice), await MemberProviderTests.chatWithAsync(host, alice)];
    await MemberProviderTests.placeAsync(host, strict, alice, work, "ask");
    await MemberProviderTests.placeAsync(host, free, alice, work, "all");
    cloud.modeIds = [];

    const refused = await Assert.throwsAsync(() => MemberProviderTests.leaveAsync(host, strict, work, isRemoved, alice), ServiceException);
    const kept = await MemberProviderTests.modesAsync(host, strict, alice);
    cloud.modeIds = ["free", "check", "read"];
    await MemberProviderTests.leaveAsync(host, strict, work, isRemoved, alice);
    if (!isRemoved) {
      cloud.modeIds = [];
      await MemberProviderTests.leaveAsync(host, free, work, isRemoved, alice);
    }

    const name = cloud.descriptor.displayName;
    Assert.areEqual(isRemoved ? Resources.formatRemovalModeNotKept(work, "Alice", strict.title, name) : Resources.formatModeNotKept("Alice", name, null),
      refused.info.message);
    Assert.areEqual("ask,check,null", [kept, await MemberProviderTests.modesAsync(host, strict, alice), await MemberProviderTests.modesAsync(host, free, alice)]
      .join(","));
  }

  @TestMethod
  public async saysToTurnTheChatsProviderOnWhereItsModeHasToChangeFirst(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["edits"];
    host.adapter.editsUnaskedModes = ["edits"];
    const far = await MemberProviderTests.cloudProviderAsync(host);
    const alice = await MemberProviderTests.teammateAsync(host, "Alice", await host.createProviderAsync("fake", "Work"));
    const chat = await MemberProviderTests.chatWithAsync(host, alice);
    await MemberProviderTests.chooseAsync(host, chat, alice, new ChatMemberSettings(null, null, null, far.id));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, alice.id, "read"));

    const on = await MemberProviderTests.refusalAsync(host, chat, alice, null);
    await host.providers.setEnabledAsync(new ProviderEnabledParams(far.id, false));
    const off = await MemberProviderTests.refusalAsync(host, chat, alice, null);
    const removal = await Assert.throwsAsync(() => host.engine.deleteProviderAsync(new ProviderIdParams(far.id)), ServiceException);

    Assert.isTrue(on.info.message.endsWith(" Choose a mode that allows more under Permissions first, or change the provider in Edit teammate."));
    Assert.isTrue(off.info.message.endsWith(
      " Turn Far on again and choose a mode that allows more under Permissions first, or change the provider in Edit teammate."));
    Assert.isTrue(removal.info.message.endsWith(" Turn Far on again and choose a mode that allows more under Permissions in that chat first."));
  }

  @TestMethod
  public async goesBackFromAProviderThatIsGoneOrToOneThatIsWithoutAMode(): Promise<void> {
    await using host = await CoreHost.createAsync();
    MemberProviderTests.giveModes(host.adapter, "look", "ask", "all");
    const [work, spare, third] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare"),
      await host.createProviderAsync("fake", "Third")];
    const [alice, bob] = [await MemberProviderTests.teammateAsync(host, "Alice", work), await MemberProviderTests.teammateAsync(host, "Bob", third)];
    const chat = await MemberProviderTests.chatWithAsync(host, alice, bob);
    for (const teammate of [alice, bob]) {
      await MemberProviderTests.chooseAsync(host, chat, teammate, new ChatMemberSettings(null, null, null, spare.id));
      await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, teammate.id, "look"));
    }

    await host.engine.deleteProviderAsync(new ProviderIdParams(third.id));
    const homeless = await MemberProviderTests.chooseAsync(host, chat, bob, null);
    await host.providers.deleteAsync(new ProviderIdParams(spare.id));
    const back = await MemberProviderTests.chooseAsync(host, chat, alice, null);

    Assert.areEqual("null,null", [homeless, back].map(t => String(t.mode)).join(","));
    Assert.areEqual("null,null", [homeless, back].map(t => String(t.settings)).join(","));
  }

  @TestMethod
  public async keepsTheExactModelOnlyInChatsOnTheProviderWhoseNameMoves(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.models = ["fake-small", "opus"];
    const [work, spare] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare")];
    const alice = await MemberProviderTests.teammateAsync(host, "Alice", work);
    const [chat, other] = [await MemberProviderTests.chatWithAsync(host, alice), await MemberProviderTests.chatWithAsync(host, alice)];
    await MemberProviderTests.chooseAsync(host, chat, alice, new ChatMemberSettings("opus", "high", null, spare.id));
    await MemberProviderTests.chooseAsync(host, other, alice, new ChatMemberSettings("opus", "high"));

    host.adapter.models = ["fake-small", "opus-5"];
    host.adapter.movingIds = { "opus-5": ["opus"] };
    await host.kinds.modelCatalogAsync(new ProviderListModelsParams("fake", spare.id));
    const [moved, own] = [await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id)),
      await host.chats.findMemberAsync(new ChatMemberParams(other.id, alice.id))];

    Assert.areEqual(JSON.stringify(new ChatMemberSettings("opus-5", "high", null, spare.id).toJson()), JSON.stringify(moved?.settings?.toJson()));
    Assert.areEqual(JSON.stringify(new ChatMemberSettings("opus", "high").toJson()), JSON.stringify(own?.settings?.toJson()));
  }

  @TestMethod
  public async checksTheChatsProviderBeforeAMessageAndAHandOff(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare")];
    const [alice, bob] = [await MemberProviderTests.teammateAsync(host, "Alice", work), await MemberProviderTests.teammateAsync(host, "Bob", work)];
    const chat = await MemberProviderTests.chatWithAsync(host, alice, bob);
    await MemberProviderTests.chooseAsync(host, chat, alice, new ChatMemberSettings(null, null, null, spare.id));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(spare.id, false));

    const refused = await Assert.throwsAsync(() => MemberProviderTests.askAsync(host, chat, alice), ServiceException);
    host.adapter.turnTexts = [["@Alice please check"]];
    await MemberProviderTests.askAsync(host, chat, bob);
    const notes = (await MemberProviderTests.messagesAsync(host, chat)).filter(t => t.teammateId === bob.id).flatMap(t => t.details.map(u => u.text));

    Assert.areEqual(Resources.formatTeammateProviderDisabled("Alice", "Spare"), refused.info.message);
    Assert.isTrue(notes.some(t => t.includes(Resources.sustainTurnedOff)));
    Assert.areEqual(1, host.adapter.requests.length);
  }

  @TestMethod
  public async takesTheTeammatesOwnProviderAndThenItsListWhenTheChatsProviderRunsOutAndStaysThereWithTheChatsChoiceKept(): Promise<void> {
    await using host = await CoreHost.createAsync();
    MemberProviderTests.giveModes(host.adapter, "look", "ask", "all");
    const [work, spare, third] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare"),
      await host.createProviderAsync("fake", "Third")];
    const alice = await MemberProviderTests.sustainedAsync(host, work, true, new TeammateFallback(spare.id, "fake-small"),
      new TeammateFallback(third.id, "fake-small", "high"));
    const chat = await MemberProviderTests.chatWithAsync(host, alice);
    const chosen = await MemberProviderTests.chooseAsync(host, chat, alice, new ChatMemberSettings("fake-large", null, null, spare.id));
    host.adapter.limits.set(spare.id, new UsageLimit(null));

    await MemberProviderTests.askAsync(host, chat, alice);
    const first = MemberProviderTests.ranOn(host);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    await MemberProviderTests.askAsync(host, chat, alice);
    const second = MemberProviderTests.ranOn(host);
    host.adapter.limits.set(third.id, new UsageLimit(null));
    await MemberProviderTests.askAsync(host, chat, alice);
    const notes = (await MemberProviderTests.messagesAsync(host, chat)).flatMap(t => t.details.map(u => u.text)).filter(t => t.includes("Third"));
    host.adapter.limits.clear();
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM accountLimits"));
    await MemberProviderTests.askAsync(host, chat, alice);

    Assert.areEqual(`${spare.id} fake-large null,${work.id} fake-small medium`, first);
    Assert.areEqual(`${first},${work.id} fake-small medium,${third.id} fake-small high`, second);
    Assert.areEqual(2, String(notes.at(-1)).split("Spare").length);
    Assert.areEqual(`${third.id} fake-small high`, MemberProviderTests.ranOn(host).split(",").at(-1));
    Assert.areEqual(JSON.stringify(chosen.settings?.toJson()),
      JSON.stringify((await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id)))?.settings?.toJson()));
  }

  @TestMethod
  public async letsNothingTakeOverForTheChatsProviderWithoutAListOrWithSustainOff(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare"),
      await host.createProviderAsync("fake", "Third")];
    host.adapter.limits.set(spare.id, new UsageLimit(null));
    for (const testCase of [new TakeOverCase(true, false), new TakeOverCase(false, true)]) {
      const alice = await MemberProviderTests.sustainedAsync(host, work, testCase.sustain, ...testCase.hasList ? [new TeammateFallback(third.id)] : []);
      const chat = await MemberProviderTests.chatWithAsync(host, alice);
      await MemberProviderTests.chooseAsync(host, chat, alice, new ChatMemberSettings(null, null, null, spare.id));
      await MemberProviderTests.askAsync(host, chat, alice);
      await host.teammates.deleteAsync(new TeammateIdParams(alice.id));
    }

    Assert.areEqual(`${spare.id},${spare.id}`, host.adapter.requests.map(t => t.provider?.id).join(","));
  }

  @TestMethod
  public async handsOffForUsageByTheProviderEachTeammateHasInTheChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const [work, spare, off] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare"),
      await host.createProviderAsync("fake", "Off")];
    const [bob, carol] = [await MemberProviderTests.teammateAsync(host, "Bob", work), await MemberProviderTests.teammateAsync(host, "Carol", work)];
    const saved = await MemberProviderTests.teammateAsync(host, "Alice", work);
    const alice = await host.teammates.updateAsync(TeammateUpdateParams.of(saved.id, { usageHandOffs: [bob.id, carol.id] }));
    const chat = await MemberProviderTests.chatWithAsync(host, alice, bob, carol);
    await MemberProviderTests.chooseAsync(host, chat, alice, new ChatMemberSettings(null, null, null, spare.id));
    await MemberProviderTests.chooseAsync(host, chat, bob, new ChatMemberSettings(null, null, null, off.id));
    await host.providers.setEnabledAsync(new ProviderEnabledParams(off.id, false));
    host.adapter.limits.set(spare.id, new UsageLimit(null));
    await MemberProviderTests.askAsync(host, chat, alice);

    await MemberProviderTests.askAsync(host, chat, alice);

    Assert.areEqual(`${spare.id},${work.id}`, host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(carol.id, (await MemberProviderTests.messagesAsync(host, chat)).at(-1)?.teammateId);
  }

  @TestMethod
  public async handsOffToTheNextTeammateWhenTheOwnProviderOfTheFirstHasNoModeAsStrictAsTheChats(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const cloud = MemberProviderTests.cloudOf(host);
    MemberProviderTests.giveModes(cloud, "read", "check", "free");
    const [work, out, third, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Out"),
      await host.createProviderAsync("fake", "Third"), await host.createProviderAsync("cloud", "Far")];
    const [bob, carol, saved] = [await MemberProviderTests.teammateAsync(host, "Bob", work), await MemberProviderTests.teammateAsync(host, "Carol", work),
      await MemberProviderTests.teammateAsync(host, "Alice", out)];
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { sustain: true, fallbacks: [new TeammateFallback(third.id)] }));
    const alice = await host.teammates.updateAsync(TeammateUpdateParams.of(saved.id, { usageHandOffs: [bob.id, carol.id] }));
    const chat = await MemberProviderTests.chatWithAsync(host, alice, bob, carol);
    await MemberProviderTests.chooseAsync(host, chat, bob, new ChatMemberSettings(null, null, null, far.id));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "read"));
    cloud.limits.set(far.id, new UsageLimit(null));
    host.adapter.limits.set(out.id, new UsageLimit(null));
    await MemberProviderTests.askAsync(host, chat, bob);
    await MemberProviderTests.askAsync(host, chat, alice);

    await MemberProviderTests.askAsync(host, chat, alice);

    Assert.areEqual(far.id, cloud.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(`${out.id},${work.id}`, host.adapter.requests.map(t => t.provider?.id).join(","));
    Assert.areEqual(carol.id, (await MemberProviderTests.messagesAsync(host, chat)).at(-1)?.teammateId);
  }

  @TestMethod
  public async listsTheChatsProviderAsChosenThere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare")];
    const alice = await MemberProviderTests.teammateAsync(host, "Alice", work);
    const chat = await MemberProviderTests.chatWithAsync(host, alice);
    await MemberProviderTests.chooseAsync(host, chat, alice, new ChatMemberSettings("fake-large", null, null, spare.id));

    const response = await host.dispatcher.dispatch(new Request("r", MethodName.ChatReplySettingsList, new ChatListParams(chat.projectId).toJson()));
    const [listed] = JsonReader.fromValue({ rows: response.payload }).readObjectArray("rows").map(t => ChatReplySettings.fromJson(t.toJson()));

    Assert.areEqual(spare.id, listed?.providerId);
    Assert.areEqual("provider,model", listed?.chosen.join(","));
  }

  private static giveModes(adapter: FakeProviderAdapter, reads: string, asks: string, all: string): void {
    adapter.modeIds = [asks, reads, all];
    adapter.readOnlyModes = [reads];
    adapter.asksBeforeEditsModes = [asks];
    adapter.unrestrictedModes = [all];
  }

  private static learning(adapter: FakeProviderAdapter): FakeProviderAdapter {
    adapter.descriptor = ProviderKind.fromJson({ ...adapter.descriptor.toJson(), learnsModes: true });
    return adapter;
  }

  private static async placeAsync(host: CoreHost, chat: Chat, teammate: Teammate, provider: Provider, mode: string): Promise<void> {
    await MemberProviderTests.chooseAsync(host, chat, teammate, new ChatMemberSettings(null, null, null, provider.id));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, teammate.id, mode));
  }

  private static async leaveAsync(host: CoreHost, chat: Chat, provider: Provider, isRemoved: boolean, ...teammates: readonly Teammate[]): Promise<void> {
    if (isRemoved)
      return host.engine.deleteProviderAsync(new ProviderIdParams(provider.id));
    for (const teammate of teammates)
      await MemberProviderTests.chooseAsync(host, chat, teammate, null);
  }

  private static async modesAsync(host: CoreHost, chat: Chat, ...teammates: readonly Teammate[]): Promise<string> {
    const modes: string[] = [];
    for (const teammate of teammates)
      modes.push(String((await host.chats.findMemberAsync(new ChatMemberParams(chat.id, teammate.id)))?.mode));
    return modes.join(",");
  }

  private static cloudOf(host: CoreHost): FakeProviderAdapter {
    const cloud = new FakeProviderAdapter("cloud");
    host.registry.register(cloud);
    return cloud;
  }

  private static cloudProviderAsync(host: CoreHost): Promise<Provider> {
    MemberProviderTests.giveModes(MemberProviderTests.cloudOf(host), "read", "check", "free");
    return host.createProviderAsync("cloud", "Far");
  }

  private static async freeAsync(host: CoreHost, name: string, provider: Provider, isChosen: boolean): Promise<Teammate> {
    const teammate = await MemberProviderTests.teammateAsync(host, name, provider);
    return isChosen ? MemberProviderTests.withModeAsync(host, teammate, "free") : teammate;
  }

  private static withModeAsync(host: CoreHost, teammate: Teammate, mode: string): Promise<Teammate> {
    return host.teammates.updateAsync(TeammateUpdateParams.of(teammate.id, { mode }, teammate.providerId));
  }

  private static async backWithAsync(host: CoreHost, chat: Chat, teammate: Teammate, provider: Provider, mode: string | null): Promise<ChatMember> {
    await MemberProviderTests.chooseAsync(host, chat, teammate, new ChatMemberSettings(null, null, null, provider.id));
    if (!Object.isNull(mode))
      await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, teammate.id, mode));
    return MemberProviderTests.chooseAsync(host, chat, teammate, null);
  }

  private static teammateAsync(host: CoreHost, name: string, provider: Provider): Promise<Teammate> {
    return host.teammates.createAsync(new TeammateCreateParams(name, `${name}'s role`, provider.id, Harness.Provider, "fake-small", "medium", null, null,
      1000));
  }

  private static async sustainedAsync(host: CoreHost, provider: Provider, sustain: boolean, ...fallbacks: readonly TeammateFallback[]): Promise<Teammate> {
    const saved = await MemberProviderTests.teammateAsync(host, "Alice", provider);
    return host.teammates.updateAsync(TeammateUpdateParams.of(saved.id, { sustain, fallbacks }));
  }

  private static ranOn(host: CoreHost): string {
    return host.adapter.requests.map(t => [t.provider?.id, t.requested.model, t.requested.effort].map(String).join(" ")).join(",");
  }

  private static async chatWithAsync(host: CoreHost, ...teammates: readonly Teammate[]): Promise<Chat> {
    const chat = await host.createChatAsync();
    for (const teammate of teammates)
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, teammate.id));
    return chat;
  }

  private static chooseAsync(host: CoreHost, chat: Chat, teammate: Teammate, settings: ChatMemberSettings | null): Promise<ChatMember> {
    return host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, teammate.id, settings));
  }

  private static refusalAsync(host: CoreHost, chat: Chat, teammate: Teammate, settings: ChatMemberSettings | null): Promise<ServiceException> {
    return Assert.throwsAsync(() => MemberProviderTests.chooseAsync(host, chat, teammate, settings), ServiceException);
  }

  private static async askAsync(host: CoreHost, chat: Chat, teammate: Teammate): Promise<void> {
    await host.engine.sendAsync(new MessageSendParams(chat.id, `@${teammate.name} go on`, null, null, [], [teammate.id]));
    await host.engine.waitForIdle();
  }

  private static messagesAsync(host: CoreHost, chat: Chat): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(chat.id, null));
  }

  private static async linesAsync(host: CoreHost, chat: Chat): Promise<readonly Message[]> {
    return (await MemberProviderTests.messagesAsync(host, chat)).filter(t => t.author === MessageAuthor.TeamRun);
  }
}
