/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ChatEngine, Resources, SignInCheck, UsageLimit } from "@noldova/teamrun.core";
import {
  AuthStatus, type Chat, ChatListParams, ChatMemberModeParams, ChatMemberParams, ChatMemberSettings, ChatMemberSettingsParams, ChatPlanFirstParams,
  ChatReplySettings, ErrorCode, Harness, MessageSendParams, MethodName, ObservedSettings, type Provider, ProviderContextWindows, ProviderIdParams,
  ProviderIdentity, ProviderListModelsParams, Request, RequestedSettings, type Response, RunningSettingsParams, SenderEnvironment, type Teammate,
  TeammateCreateParams, TeammateFallback, TeammateUpdateParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";

@TestClass
export class ReplySettingsReaderTests {
  @TestMethod
  public async givesWhatEachTeammatesNextReplyInAChatAsksForAndWhichOfItIsSetThere(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chat = await host.createChatAsync();
    const [alice, bob] = [await ReplySettingsReaderTests.teammateAsync(host, "Alice"), await ReplySettingsReaderTests.teammateAsync(host, "Bob")];
    for (const teammate of [alice, bob])
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, teammate.id));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, bob.id, "plan"));
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, bob.id, new ChatMemberSettings("fake-large", "high", "fast")));

    const listed = await ReplySettingsReaderTests.listAsync(host, chat);
    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice @Bob go", alice, bob);
    const asked = host.adapter.requests.map(t => JSON.stringify(t.requested.toJson())).sort();

    Assert.areEqual(JSON.stringify(asked), JSON.stringify(listed.map(t => JSON.stringify(t.requested.toJson())).sort()));
    Assert.areEqual("Alice fake-small medium null ask []|Bob fake-large high fast plan [model,effort,speed,mode]",
      ReplySettingsReaderTests.textOf(listed, [alice, bob]));
  }

  @TestMethod
  public async givesTheTeammatesOwnAgainOnceTheChatsAreCleared(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chat = await host.createChatAsync();
    const alice = await ReplySettingsReaderTests.teammateAsync(host, "Alice");
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, "high")));

    const set = await ReplySettingsReaderTests.listAsync(host, chat);
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, null));
    const cleared = await ReplySettingsReaderTests.listAsync(host, chat);

    Assert.areEqual("Alice fake-small high null ask [effort]", ReplySettingsReaderTests.textOf(set, [alice]));
    Assert.areEqual("Alice fake-small medium null ask []", ReplySettingsReaderTests.textOf(cleared, [alice]));
  }

  @TestMethod
  public async givesTheChatsTeammatesOwnOnceItAnsweredThere(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chat = await host.createChatAsync();
    const provider = await host.providerOfAsync();

    const before = await ReplySettingsReaderTests.listAsync(host, chat);
    const requested = new RequestedSettings("fake", "fake-large", "high", null, "plan");
    await host.answeredByAsync(chat.id, requested, provider.id);
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chat.id, "Hello", null, null), requested, provider.id));
    await host.engine.waitForIdle();
    const [settings] = await ReplySettingsReaderTests.listAsync(host, chat);

    Assert.areEqual(0, before.length);
    Assert.areEqual(JSON.stringify([await host.answererAsync(chat.id), provider.id, "fake-large", "high", "plan", false, false]), JSON.stringify([settings?.teammateId, settings?.providerId,
      settings?.requested.model, settings?.requested.effort, settings?.requested.mode, settings?.isChosen("provider"), settings?.isChosen("mode")]));
  }

  @TestMethod
  public async saysThatTheProviderNoLongerOffersTheModelOnceItsListWasRead(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chat = await host.createChatAsync();
    const alice = await ReplySettingsReaderTests.teammateAsync(host, "Alice");
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));

    const unread = await ReplySettingsReaderTests.listAsync(host, chat);
    host.adapter.models = ["fake-large"];
    await host.kinds.modelCatalogAsync(new ProviderListModelsParams("fake", alice.providerId));
    const read = await ReplySettingsReaderTests.listAsync(host, chat);

    Assert.areEqual("false,true", [...unread, ...read].map(t => t.unavailableModel).join(","));
    Assert.areEqual("fake-small", read[0]?.requested.model);
  }

  @TestMethod
  public async givesTheModelAndEffortOfTheRunningOrLastReplyOnlyWhenTheNextOnesDiffer(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chat = await host.createChatAsync();
    const alice = await ReplySettingsReaderTests.teammateAsync(host, "Alice");
    const ran: (string | null)[] = [];
    host.adapter.holdTurn = async () => {
      ran.push(await ReplySettingsReaderTests.ranAsync(host, chat));
      await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings("fake-large", "high")));
      ran.push(await ReplySettingsReaderTests.ranAsync(host, chat));
    };

    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);
    ran.push(await ReplySettingsReaderTests.ranAsync(host, chat));
    await host.kinds.modelCatalogAsync(new ProviderListModelsParams("fake", alice.providerId));
    ran.push(await ReplySettingsReaderTests.ranAsync(host, chat));
    host.adapter.holdTurn = null;
    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice again", alice);
    ran.push(await ReplySettingsReaderTests.ranAsync(host, chat));
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings("fake-large", "medium")));
    ran.push(await ReplySettingsReaderTests.ranAsync(host, chat));

    Assert.areEqual("null|fake-small medium|fake-small medium|fake-small medium|null|fake-large high", ran.map(t => String(t)).join("|"));
  }

  @TestMethod
  public async namesAnEffortAndASpeedLeftToTheModelAsChosenInTheChat(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chat = await host.createChatAsync();
    const main = await host.createProviderAsync("fake", "Main");
    const alice = await ReplySettingsReaderTests.sustainedAsync(host, main, await host.createProviderAsync("fake", "Spare"));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, null, null, null, true, true)));

    const [own] = await ReplySettingsReaderTests.listAsync(host, chat);

    Assert.areEqual(JSON.stringify([null, null, ["effort", "speed"]]), JSON.stringify([own?.requested.effort, own?.requested.speed, own?.chosen]));
  }

  @TestMethod
  public async givesTheFallbackALimitMovesTheNextReplyTo(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chat = await host.createChatAsync();
    const [main, spare] = [await host.createProviderAsync("fake", "Main"), await host.createProviderAsync("fake", "Spare")];
    const alice = await ReplySettingsReaderTests.sustainedAsync(host, main, spare);
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, "high")));

    const [own] = await ReplySettingsReaderTests.listAsync(host, chat);
    host.adapter.limits.set(main.id, new UsageLimit(new Date(host.timer.now() + 3_600_000).toISOString()));
    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);
    const [moved] = await ReplySettingsReaderTests.listAsync(host, chat);

    Assert.areEqual(JSON.stringify([main.id, "fake-small", "high", ["effort"]]),
      JSON.stringify([own?.providerId, own?.requested.model, own?.requested.effort, own?.chosen]));
    Assert.areEqual(JSON.stringify([spare.id, "fake-large", "high", ["effort"]]),
      JSON.stringify([moved?.providerId, moved?.requested.model, moved?.requested.effort, moved?.chosen]));
  }

  @TestMethod
  @TestData("offers all of it", "fake-small high fast", "model,effort,speed")
  @TestData("has no speeds", "fake-small high null", "model,effort")
  @TestData("doesn't offer the model", "fake-large null null", "")
  @TestData("can't list its models", "fake-small high fast", "model,effort,speed")
  @TestData("lists only some of its models", "fake-small high fast", "model,effort,speed")
  public async holdsTheChatsModelEffortAndSpeedOnAnotherAccountThatOffersThemTurnAfterTurn(account: string, expected: string, chosen: string): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    host.adapter.speeds = { "fake-small": ["fast"] };
    const chat = await host.createChatAsync();
    const [main, spare] = [await host.createProviderAsync("fake", "Main"), await host.createProviderAsync("fake", "Spare")];
    const alice = await ReplySettingsReaderTests.sustainedAsync(host, main, spare);
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings("fake-small", "high", "fast")));
    if (account === "has no speeds")
      host.adapter.speeds = {};
    if (account === "doesn't offer the model" || account === "lists only some of its models")
      host.adapter.models = ["fake-large"];
    host.adapter.listModelsPartial = account === "lists only some of its models";
    host.adapter.listModelsFailure = account === "can't list its models" ? new Error("Signed out") : null;
    host.adapter.limits.set(main.id, new UsageLimit(new Date(host.timer.now() + 3_600_000).toISOString()));

    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);
    host.adapter.limits.delete(main.id);
    host.timer.jump(3_600_001);
    const [next] = await ReplySettingsReaderTests.listAsync(host, chat);
    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go on", alice);

    const asked = host.adapter.requests.slice(1).map(t => [t.provider?.id, t.requested.model, String(t.requested.effort), String(t.requested.speed)].join(" "));
    Assert.areEqual([1, 2].map(() => `${spare.id} ${expected}`).join("|"), asked.join("|"));
    Assert.areEqual(expected, [next?.requested.model, String(next?.requested.effort), String(next?.requested.speed)].join(" "));
    Assert.areEqual(chosen, String(next?.chosen.join(",")));
    const worksOn = (await host.teammates.findAsync(alice.id))?.worksOn;
    Assert.areEqual(`${spare.id} fake-large`, `${String(worksOn?.providerId)} ${String(worksOn?.model)}`);
  }

  @TestMethod
  @TestData("a model only the next account offers", "spare-only high fast", "spare-only high fast", "fake-small medium null", "")
  @TestData("an effort only the next account offers", "null max null", "fake-large max null", "fake-small medium null", "")
  @TestData("a speed for that account's model", "null null fast", "fake-large null fast", "fake-small medium null", "")
  @TestData("a model only the teammate's own account offers", "fake-small high null", "fake-large null null", "fake-small high null", "model,effort")
  @TestData("a model neither offers", "gone null null", "fake-large null null", "fake-small medium null", "")
  public async checksAChoiceForTheChatByTheAccountEachReplyRunsOn(_: string, given: string, expected: string, back: string,
    chosen: string): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chat = await host.createChatAsync();
    const [main, spare] = [await host.createProviderAsync("fake", "Main"), await host.createProviderAsync("fake", "Spare")];
    ReplySettingsReaderTests.offerMoreOn(host, spare);
    const alice = await ReplySettingsReaderTests.sustainedAsync(host, main, spare);
    host.adapter.limits.set(main.id, new UsageLimit(new Date(host.timer.now() + 3_600_000).toISOString()));
    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);
    const before = host.adapter.requests.length;
    const [model = null, effort = null, speed = null] = given.split(" ").map(t => t === "null" ? null : t);

    const response = await host.dispatcher.dispatch(new Request("r", MethodName.ChatSetMemberSettings,
      new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(model, effort, speed)).toJson()));
    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go on", alice);

    const asked = host.adapter.requests.slice(before).map(t => [t.provider?.id, t.requested.model, String(t.requested.effort), String(t.requested.speed)].join(" "));
    Assert.areEqual(model === "gone" ? "Spare" : String.empty, response.info?.message.match(/Spare|Main/u)?.[0] ?? String.empty);
    Assert.areEqual(`${spare.id} ${expected}`, asked.join("|"));
    Assert.areEqual(main.id, (await host.teammates.findAsync(alice.id))?.providerId);
    const saved = (await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id)))?.settings ?? null;
    Assert.isNull(saved?.providerId ?? null);

    host.adapter.limits.delete(main.id);
    host.timer.jump(3_600_001);
    host.adapter.limits.set(spare.id, new UsageLimit(new Date(host.timer.now() + 3_600_000).toISOString()));
    const moving = host.adapter.requests.length;
    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go on after the reset", alice);
    const next = await ReplySettingsReaderTests.listAsync(host, chat);
    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice and once more", alice);

    const returned = host.adapter.requests.slice(moving)
      .map(t => [t.provider?.id, t.requested.model, t.requested.effort, t.requested.speed].map(String).join(" "));
    Assert.areEqual([`${spare.id} ${expected}`, `${main.id} ${back}`, `${main.id} ${back}`].join("|"), returned.join("|"));
    Assert.areEqual(`${main.id} ${back} [${chosen}]`, next.map(({ providerId, requested, chosen: marked }) =>
      `${[providerId, requested.model, requested.effort, requested.speed].map(String).join(" ")} [${marked.join(",")}]`).join("|"));
    Assert.areEqual(JSON.stringify(saved), JSON.stringify((await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id)))?.settings ?? null));
  }

  @TestMethod
  @TestData("Sustain is off", "spare-only high fast", "spare-only high fast", "fake-small medium null")
  @TestData("Sustain is off", "null max null", "fake-large max null", "fake-small medium null")
  @TestData("Sustain is off", "null null fast", "fake-large null fast", "fake-small medium null")
  @TestData("the chat names the account", "spare-only high fast", "spare-only high fast", "null null null")
  @TestData("the chat names the account", "null max null", "fake-large max null", "null null null")
  @TestData("the chat names the account", "null null fast", "fake-large null fast", "null null null")
  public async checksTheChatsChoiceOnTheAccountItGoesBackToWhen(way: string, given: string, expected: string, back: string): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chat = await host.createChatAsync();
    const [main, spare] = [await host.createProviderAsync("fake", "Main"), await host.createProviderAsync("fake", "Spare")];
    ReplySettingsReaderTests.offerMoreOn(host, spare);
    const isNamed = way === "the chat names the account";
    const until = (hours: number): UsageLimit => new UsageLimit(new Date(host.timer.now() + hours * 3_600_000).toISOString());
    const alice = isNamed ? await ReplySettingsReaderTests.namedAsync(host, chat, main, spare)
      : await ReplySettingsReaderTests.sustainedAsync(host, main, spare);
    const named = isNamed ? main.id : null;
    host.adapter.limits.set(main.id, until(1));
    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);
    const [model = null, effort = null, speed = null] = given.split(" ").map(t => t === "null" ? null : t);
    const response = await host.dispatcher.dispatch(new Request("r", MethodName.ChatSetMemberSettings,
      new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(model, effort, speed, named)).toJson()));
    const before = host.adapter.requests.length;
    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go on", alice);
    const saved = (await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id)))?.settings ?? null;

    host.adapter.limits.delete(main.id);
    host.timer.jump(3_600_001);
    if (isNamed) {
      host.adapter.limits.set(spare.id, until(1));
      await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go on after the reset", alice);
    }
    else
      await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { sustain: false }));
    const [next] = await ReplySettingsReaderTests.listAsync(host, chat);
    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice and once more", alice);

    const asked = host.adapter.requests.slice(before).filter(t => [main.id, spare.id].includes(String(t.provider?.id)))
      .map(t => [t.provider?.id, t.requested.model, t.requested.effort, t.requested.speed].map(String).join(" "));
    Assert.areEqual(String.empty, response.info?.message ?? String.empty);
    const [there, returned] = [`${spare.id} ${expected}`, `${main.id} ${back}`];
    Assert.areEqual((isNamed ? [there, there, returned, returned] : [there, returned]).join("|"), asked.join("|"));
    Assert.areEqual(`${main.id} ${back} [${isNamed ? "provider" : ""}]`,
      `${[next?.providerId, next?.requested.model, next?.requested.effort, next?.requested.speed].map(String).join(" ")} [${String(next?.chosen.join(","))}]`);
    Assert.areEqual(named, saved?.providerId ?? null);
    Assert.areEqual(JSON.stringify(saved), JSON.stringify((await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id)))?.settings ?? null));
  }

  @TestMethod
  @TestData("spare-only high fast")
  @TestData("null max null")
  @TestData("null null fast")
  public async checksAWaitingRepliesChoiceForTheChatAlsoOnceItIsCleared(given: string): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chat = await host.createChatAsync();
    const [main, spare] = [await host.createProviderAsync("fake", "Main"), await host.createProviderAsync("fake", "Spare")];
    ReplySettingsReaderTests.offerMoreOn(host, spare);
    const alice = await ReplySettingsReaderTests.sustainedAsync(host, main, spare);
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, main.id, Harness.Provider, "fake-small", null));
    host.adapter.limits.set(main.id, new UsageLimit(new Date(host.timer.now() + 3_600_000).toISOString()));
    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);
    const [model = null, effort = null, speed = null] = given.split(" ").map(t => t === "null" ? null : t);
    const chooseAsync = async (settings: ChatMemberSettings | null): Promise<string> => (await host.dispatcher.dispatch(new Request("r",
      MethodName.ChatSetMemberSettings, new ChatMemberSettingsParams(chat.id, alice.id, settings).toJson()))).info?.message ?? String.empty;
    const refused = [await chooseAsync(new ChatMemberSettings(model, effort, speed))];
    host.adapter.limits.delete(main.id);
    host.timer.jump(3_600_001);
    await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { sustain: false }));
    const before = host.adapter.requests.length;
    host.adapter.afterDetails = async () => {
      host.adapter.afterDetails = null;
      refused.push(await chooseAsync(null));
    };

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Bob @Alice go on", null, null, [], [bob.id, alice.id]));
    await host.engine.waitForIdle();

    const asked = host.adapter.requests.slice(before)
      .map(t => [t.provider?.id, t.requested.model, t.requested.effort, t.requested.speed].map(String).join(" "));
    Assert.areEqual(",", refused.join());
    Assert.isNull((await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id)))?.settings ?? null);
    Assert.areEqual(2, asked.length);
    Assert.areEqual(`${main.id} fake-small medium null`, asked.at(-1));
  }

  @TestMethod
  @TestData("listed", 1)
  @TestData("known", 0)
  @TestData("failing", 1)
  public async asksEachProviderAtMostOnceForWhatItsModelsOfferHoweverManyChatsThereAre(way: string, expected: number): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chats = [await host.createChatAsync(), await host.createChatAsync(), await host.createChatAsync()];
    const [main, spare] = [await host.createProviderAsync("fake", "Main"), await host.createProviderAsync("fake", "Spare")];
    const windows = new ProviderContextWindows([], 100_000, 1_000_000, false);
    host.adapter.contextWindows = { "fake-small": windows, "fake-large": windows };
    const alice = await ReplySettingsReaderTests.sustainedAsync(host, main, spare);
    await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { contextWindow: 400_000 }, main.id));
    for (const chat of chats) {
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
      await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, "high")));
    }
    host.adapter.limits.set(main.id, new UsageLimit(new Date(host.timer.now() + 3_600_000).toISOString()));
    for (const provider of way === "known" ? [main, spare] : [])
      await host.kinds.modelCatalogAsync(new ProviderListModelsParams("fake", provider.id));
    host.adapter.listModelsFailure = way === "failing" ? new Error("Signed out") : null;
    const before = host.adapter.refreshes.length;

    for (const chat of chats)
      await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);
    const afterReplies = host.adapter.refreshes.length;
    for (const chat of chats)
      Assert.areEqual("400000 high", (await ReplySettingsReaderTests.listAsync(host, chat)).map(t => `${String(t.requested.contextWindow)} ${String(t.requested.effort)}`).join());

    Assert.areEqual(expected, afterReplies - before);
    Assert.areEqual(expected, host.adapter.refreshes.length - before);
    Assert.areEqual("400000,400000,400000",
      host.adapter.requests.filter(t => t.provider?.id === spare.id).map(t => String(t.requested.contextWindow)).join());
  }

  @TestMethod
  public async asksAProviderAgainForItsModelsOnlyOnceItsSignInOrItsProgramsVersionChanged(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chat = await host.createChatAsync();
    const [main, spare] = [await host.createProviderAsync("fake", "Main"), await host.createProviderAsync("fake", "Spare")];
    const alice = await ReplySettingsReaderTests.sustainedAsync(host, main, spare);
    await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { contextWindow: 400_000 }, main.id));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    host.adapter.limits.set(main.id, new UsageLimit(new Date(host.timer.now() + 3_600_000).toISOString()));
    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);
    const seen: string[] = [];
    const lookAsync = async (maximum: number, change: () => Promise<unknown>): Promise<void> => {
      host.adapter.contextWindows = { "fake-large": new ProviderContextWindows([], 100_000, maximum, false) };
      await change();
      const before = host.adapter.refreshes.length;
      const listed = [...await ReplySettingsReaderTests.listAsync(host, chat), ...await ReplySettingsReaderTests.listAsync(host, chat)];
      seen.push(`${listed.map(t => String(t.requested.contextWindow)).join(" ")} ${host.adapter.refreshes.length - before}`);
    };
    const checkAsync = (identity: string, version: string): Promise<Provider> => {
      host.adapter.signInCheck = new SignInCheck(AuthStatus.LoggedIn, new ProviderIdentity(identity, "plus"), version, null);
      return host.providers.checkAsync(new ProviderIdParams(spare.id));
    };

    await lookAsync(1_000_000, () => checkAsync("one@example.com", "1.0.0"));
    await lookAsync(300_000, () => Promise.resolve());
    await lookAsync(250_000, () => checkAsync("one@example.com", "2.0.0"));
    await lookAsync(200_000, () => checkAsync("two@example.com", "2.0.0"));
    await lookAsync(150_000, () => host.kinds.modelCatalogAsync(new ProviderListModelsParams("fake", spare.id)));
    host.adapter.listModelsFailure = new Error("Signed out");
    await lookAsync(120_000, () => checkAsync("two@example.com", "3.0.0"));

    Assert.areEqual("400000 400000 1|400000 400000 0|250000 250000 1|200000 200000 1|150000 150000 0|400000 400000 1", seen.join("|"));
  }

  @TestMethod
  @TestData("failed")
  @TestData("partial")
  public async asksAgainAMinuteAfterAReadOfTheModelsFailedSoTheNextReplyIsChecked(way: string): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chat = await host.createChatAsync();
    const [main, spare] = [await host.createProviderAsync("fake", "Main"), await host.createProviderAsync("fake", "Spare")];
    const alice = await ReplySettingsReaderTests.sustainedAsync(host, main, spare);
    await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { contextWindow: 400_000 }, main.id));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    host.adapter.contextWindows = { "fake-small": new ProviderContextWindows([], 100_000, 1_000_000, false),
      "fake-large": new ProviderContextWindows([], 100_000, 200_000, false) };
    host.adapter.listModelsFailure = way === "failed" ? new Error("No network") : null;
    host.adapter.listModelsPartial = way === "partial";
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings("gone", null)));
    host.adapter.limits.set(main.id, new UsageLimit(new Date(host.timer.now() + 3_600_000).toISOString()));
    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);
    host.adapter.listModelsFailure = null;
    host.adapter.listModelsPartial = false;

    const listModels = host.adapter.listModels.bind(host.adapter);
    const reads: string[] = [];
    host.adapter.listModels = (provider, refresh, workingDirectory, wait) => {
      reads.push(String(provider?.label));
      return listModels(provider, refresh, workingDirectory, wait);
    };

    for (const wait of [Resources.modelsRetryInterval - 1, 1, Resources.modelsRetryInterval]) {
      host.timer.jump(wait);
      await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go on", alice);
      reads.push("replied");
    }

    Assert.areEqual("replied,Main,Spare,replied,replied", reads.join());
    Assert.areEqual("gone null|gone null|fake-large 200000|fake-large 200000", host.adapter.requests.filter(t => t.provider?.id === spare.id)
      .map(t => `${String(t.requested.model)} ${String(t.requested.contextWindow)}`).join("|"));
  }

  @TestMethod
  public async letsTheContextWindowGoAlongUncheckedInAnEngineThatKnowsNoModels(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chat = await host.createChatAsync();
    const [main, spare] = [await host.createProviderAsync("fake", "Main"), await host.createProviderAsync("fake", "Spare")];
    const alice = await ReplySettingsReaderTests.sustainedAsync(host, main, spare);
    await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { contextWindow: 400_000 }, main.id));
    host.adapter.limits.set(main.id, new UsageLimit(new Date(host.timer.now() + 3_600_000).toISOString()));
    const engine = new ChatEngine(host.context, host.projects, host.chats, host.messages, host.approvals, host.providers, host.teammates, host.registry,
      host.events, null, undefined, null, undefined, host.tasks, null, null, null, null, null, null, undefined, undefined, host.timer);

    await engine.sendAsync(new MessageSendParams(chat.id, "@Alice go", null, null, [], [alice.id]));
    await engine.waitForIdle();
    await engine.shutdown();

    Assert.areEqual(`${main.id} 400000|${spare.id} 400000`,
      host.adapter.requests.map(t => `${String(t.provider?.id)} ${String(t.requested.contextWindow)}`).join("|"));
  }

  @TestMethod
  public async usesTheEntrysModelOnAnotherProviderAndTheChatsAgainOnceItIsBack(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const other = new FakeProviderAdapter("other");
    other.modeIds = ["look"];
    other.readOnlyModes = ["look"];
    host.registry.register(other);
    const chat = await host.createChatAsync();
    const [main, spare] = [await host.createProviderAsync("fake", "Main"), await host.createProviderAsync("other", "Spare")];
    const alice = await ReplySettingsReaderTests.sustainedAsync(host, main, spare);
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings("fake-small", "high")));
    host.adapter.limits.set(main.id, new UsageLimit(new Date(host.timer.now() + 3_600_000).toISOString()));

    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);
    const [away] = await ReplySettingsReaderTests.listAsync(host, chat);
    host.adapter.limits.delete(main.id);
    host.timer.jump(3_600_001);
    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go on", alice);

    Assert.areEqual("fake-large null []", `${String(away?.requested.model)} ${String(away?.requested.effort)} [${String(away?.chosen.join(","))}]`);
    Assert.areEqual("fake-large null", other.requests.map(t => `${String(t.requested.model)} ${String(t.requested.effort)}`).join("|"));
    Assert.areEqual("fake-small high|fake-small high", host.adapter.requests.map(t => `${String(t.requested.model)} ${String(t.requested.effort)}`).join("|"));
  }

  @TestMethod
  public async leavesOutATeammateWhoseProviderIsGoneAndNamesPlanFirst(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    const gone = await host.createProviderAsync("fake", "Gone");
    const alice = await ReplySettingsReaderTests.teammateAsync(host, "Alice");
    const orphan = await host.teammates.createAsync(new TeammateCreateParams("Orphan", null, gone.id, Harness.Provider, null, null));
    for (const teammate of [alice, orphan])
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, teammate.id));
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    await host.providers.deleteAsync(new ProviderIdParams(gone.id));

    const listed = await ReplySettingsReaderTests.listAsync(host, chat);

    Assert.areEqual(JSON.stringify([[alice.id, true]]), JSON.stringify(listed.map(t => [t.teammateId, t.requested.planFirst])));
  }

  @TestMethod
  public async readsTheRunningRepliesOwnValuesAndTheNewOnesOnlyInTheNextReply(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chat = await host.createChatAsync();
    const alice = await ReplySettingsReaderTests.teammateAsync(host, "Alice");
    const read: string[] = [];
    const tokens: string[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      if (Object.isNull(token))
        throw new Error("The turn carried no sender token.");
      tokens.push(token);
      await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings("fake-large", "high", "fast")));
      read.push(JSON.stringify((await ReplySettingsReaderTests.readAsync(host, token)).payload));
    };

    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);
    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice again", alice);
    const ended = await ReplySettingsReaderTests.readAsync(host, tokens[0] ?? String.empty);

    Assert.areEqual(JSON.stringify([JSON.stringify({ provider: "fake", model: "fake-small", effort: "Medium", mode: "Ask first" }),
      JSON.stringify({ provider: "fake", model: "fake-large", effort: "High", speed: "Fast", mode: "Ask first" })]),
      JSON.stringify(read));
    Assert.areEqual(ErrorCode.Unauthorized, ended.info?.name);
  }

  @TestMethod
  public async readsTheIdsWhenTheProviderCantListItsModels(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chat = await host.createChatAsync();
    const alice = await ReplySettingsReaderTests.teammateAsync(host, "Alice");
    host.adapter.listModelsFailure = new Error("offline");
    const read: string[] = [];
    host.adapter.holdTurn = async request => {
      read.push(JSON.stringify((await ReplySettingsReaderTests.readAsync(host, SenderEnvironment.read(request.environment) ?? String.empty)).payload));
    };

    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);

    Assert.areEqual(JSON.stringify([JSON.stringify({ provider: "fake", model: "fake-small", effort: "Medium", mode: "Ask first" })]),
      JSON.stringify(read));
  }

  @TestMethod
  public async readsItsProvidersNameAndTheKindsDefaultModelForATeammateATeammatesSendStarted(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const other = new FakeProviderAdapter("other", true);
    host.registry.register(other);
    for (const adapter of [host.adapter, other]) {
      adapter.modeIds = ["bypass"];
      adapter.unrestrictedModes = ["bypass"];
    }
    other.observesRequested = true;
    const [chat, target] = [await host.createChatAsync(), await host.createChatAsync()];
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
    const read: Response[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment) ?? String.empty;
      await host.engine.sendAsync(await host.askAsync(new MessageSendParams(target.id, "Hello", null, null, [], [], null, token),
        new RequestedSettings("other", null, null), null));
    };
    other.holdTurn = async request => {
      read.push(await ReplySettingsReaderTests.readAsync(host, SenderEnvironment.read(request.environment) ?? String.empty));
    };

    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);
    await host.engine.waitForIdle();

    Assert.areEqual(1, read.length);
    const settings = JsonReader.fromValue(read[0]?.payload);
    Assert.areEqual(`other ${String(other.models[0])}`, `${settings.readString("provider")} ${settings.readString("model")}`);
  }

  @TestMethod
  public async givesTheModelTheProviderReallyRanWhenItIsNotTheOneAskedFor(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    host.adapter.observesRequested = false;
    const chat = await host.createChatAsync();
    const alice = await ReplySettingsReaderTests.teammateAsync(host, "Alice");
    await host.kinds.modelCatalogAsync(new ProviderListModelsParams("fake", alice.providerId));

    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);

    Assert.areEqual("fake-large high", await ReplySettingsReaderTests.ranAsync(host, chat));
  }

  @TestMethod
  public async readsTheProvidersDefaultModelWhenTheAskedOneIsUnavailableAndNoModeWhenTheProviderHasNone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.providerOfAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, provider.id, Harness.Provider, "fake-large", null));
    const read: string[] = [];
    host.adapter.holdTurn = async request => {
      await host.adapter.lastListener?.onObservedAsync(new ObservedSettings("fake", null, null, null, true));
      read.push(JSON.stringify((await ReplySettingsReaderTests.readAsync(host, SenderEnvironment.read(request.environment) ?? String.empty)).payload));
    };

    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);

    Assert.areEqual(JSON.stringify([JSON.stringify({ provider: "fake", model: "fake-small" })]), JSON.stringify(read));
  }

  @TestMethod
  public async givesTheModelTheRunningReplyAskedForUntilTheProviderReportsOneAndNothingWhenItAskedForNone(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chat = await host.createChatAsync();
    const provider = await host.providerOfAsync();
    const [alice, bob] = [await ReplySettingsReaderTests.teammateAsync(host, "Alice"),
      await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null, null, "ask"))];
    const listed: string[] = [];
    host.adapter.holdTurn = async () => {
      await host.adapter.lastListener?.onObservedAsync(new ObservedSettings("fake", null, null, null));
      for (const teammate of [alice, bob].slice(listed.length, listed.length + 1)) {
        await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, teammate.id, new ChatMemberSettings("fake-large", "high")));
        const settings = (await ReplySettingsReaderTests.listAsync(host, chat)).find(t => t.teammateId === teammate.id);
        listed.push(`${String(settings?.requested.model)} ${JSON.stringify(settings?.ran)}`);
      }
    };

    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);
    await ReplySettingsReaderTests.askAsync(host, chat, "@Bob go", bob);

    Assert.areEqual(JSON.stringify([`fake-large ${JSON.stringify(new ChatMemberSettings("fake-small", "medium"))}`, "fake-large null"]),
      JSON.stringify(listed));
  }

  @TestMethod
  public async namesTheModelAReplyWasReroutedToBeforeTheModelsAreReadAndWhenTheyDontListIt(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    host.adapter.observesRequested = false;
    const chat = await host.createChatAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, (await host.providerOfAsync()).id, Harness.Provider, "fake-small",
      "high"));

    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);
    const unread = await ReplySettingsReaderTests.ranAsync(host, chat);
    host.adapter.models = ["fake-small"];
    await host.kinds.modelCatalogAsync(new ProviderListModelsParams("fake", alice.providerId));

    Assert.areEqual("fake-large high|fake-large high", `${String(unread)}|${String(await ReplySettingsReaderTests.ranAsync(host, chat))}`);
  }

  @TestMethod
  public async namesNoModelAReplyRanWhenTheProviderRefusedTheAskedOne(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chat = await host.createChatAsync();
    const alice = await ReplySettingsReaderTests.teammateAsync(host, "Alice");
    const ran: (string | null)[] = [];
    host.adapter.holdTurn = async () => {
      await host.adapter.lastListener?.onObservedAsync(new ObservedSettings("fake", null, null, null, true));
      ran.push(await ReplySettingsReaderTests.ranAsync(host, chat));
      await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings("fake-large", "high")));
      ran.push(await ReplySettingsReaderTests.ranAsync(host, chat));
    };

    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);

    Assert.areEqual("null|null medium", ran.map(t => String(t)).join("|"));
  }

  @TestMethod
  public async readsTheModeAReplyWorksInOnceItsPlanIsApprovedAndPlanAgainOnceItReturnsToIt(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    const alice = await ReplySettingsReaderTests.teammateAsync(host, "Alice");
    await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
    const modes: string[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment) ?? String.empty;
      modes.push(await ReplySettingsReaderTests.modeAsync(host, token));
      await host.adapter.lastListener?.onPlanLeftAsync("ask");
      modes.push(await ReplySettingsReaderTests.modeAsync(host, token));
      await host.engine.planFirstAsync(chat.id);
      modes.push(await ReplySettingsReaderTests.modeAsync(host, token));
    };

    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);

    Assert.areEqual("Plan|Ask first|Plan", modes.join("|"));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async readsTheModeAReplyThatChosePlanDirectlyWorksInOnceItLeftItAndPlanAgainOnceItReturnsToIt(confirmed: boolean): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    host.adapter.planMode = "plan";
    const chat = await host.createChatAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, (await host.providerOfAsync()).id, Harness.Provider, "fake-small",
      "medium", null, "plan"));
    const modes: string[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment) ?? String.empty;
      modes.push(await ReplySettingsReaderTests.modeAsync(host, token));
      if (confirmed)
        await host.adapter.lastListener?.onPlanLeftAsync("ask");
      else
        host.adapter.lastListener?.onWorkingMode?.("ask");
      modes.push(await ReplySettingsReaderTests.modeAsync(host, token));
      await host.chats.setPlanFirstAsync(new ChatPlanFirstParams(chat.id, true));
      await host.engine.planFirstAsync(chat.id);
      modes.push(await ReplySettingsReaderTests.modeAsync(host, token));
    };

    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);

    Assert.areEqual("Plan|Ask first|Plan", modes.join("|"));
  }

  @TestMethod
  public async readsTheModelEffortAndSpeedOfOneMomentWhenTheProviderReportsNewOnesWhileItsModelsAreRead(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chat = await host.createChatAsync();
    const alice = await ReplySettingsReaderTests.teammateAsync(host, "Alice");
    const read: string[] = [];
    host.adapter.holdTurn = async request => {
      const models = Promise.withResolvers<void>();
      const asked = host.adapter.refreshes.length;
      host.adapter.listModelsHold = models.promise;
      const reading = ReplySettingsReaderTests.readAsync(host, SenderEnvironment.read(request.environment) ?? String.empty);
      await host.until("the models are read", () => host.adapter.refreshes.length > asked);
      await host.adapter.lastListener?.onObservedAsync(new ObservedSettings("fake", "fake-large", "high", null, false, "fast"));
      models.resolve();
      read.push(JSON.stringify((await reading).payload));
    };

    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);

    Assert.areEqual(JSON.stringify([JSON.stringify({ provider: "fake", model: "fake-large", effort: "High", speed: "Fast", mode: "Ask first" })]),
      JSON.stringify(read));
  }

  @TestMethod
  public async readsNoSpeedTheProviderSaysIsUnavailableAndTheAskedOneUntilItReportsAny(): Promise<void> {
    await using host = await ReplySettingsReaderTests.hostAsync();
    const chat = await host.createChatAsync();
    const alice = await ReplySettingsReaderTests.teammateAsync(host, "Alice");
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings("fake-large", "high", "fast")));
    const speeds: string[] = [];
    host.adapter.holdTurn = async request => {
      for (const reason of [null, "cooldown", "extra_usage_disabled"]) {
        await host.adapter.lastListener?.onObservedAsync(new ObservedSettings("fake", null, null, null, false, null, reason));
        const read = await ReplySettingsReaderTests.readAsync(host, SenderEnvironment.read(request.environment) ?? String.empty);
        const settings = JsonReader.fromValue(read.payload);
        speeds.push(settings.hasField("speed") ? settings.readString("speed") : "none");
      }
    };

    await ReplySettingsReaderTests.askAsync(host, chat, "@Alice go", alice);

    Assert.areEqual("Fast|none|none", speeds.join("|"));
  }

  private static async modeAsync(host: CoreHost, token: string): Promise<string> {
    return JsonReader.fromValue((await ReplySettingsReaderTests.readAsync(host, token)).payload).readString("mode");
  }

  private static async hostAsync(): Promise<CoreHost> {
    const host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan"];
    host.adapter.modeNames = new Map([["ask", "Ask first"], ["plan", "Plan"]]);
    host.adapter.observesRequested = true;
    host.adapter.speeds = { "fake-large": ["fast"] };
    return host;
  }

  private static async teammateAsync(host: CoreHost, name: string): Promise<Teammate> {
    return await host.teammates.createAsync(new TeammateCreateParams(name, `${name}'s role`, (await host.providerOfAsync()).id, Harness.Provider,
      "fake-small", "medium",
      null, "ask"));
  }

  private static async sustainedAsync(host: CoreHost, main: Provider, spare: Provider): Promise<Teammate> {
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, main.id, Harness.Provider, "fake-small", "medium"));
    return await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { sustain: true, fallbacks: [new TeammateFallback(spare.id, "fake-large")] }));
  }

  private static async namedAsync(host: CoreHost, chat: Chat, main: Provider, spare: Provider): Promise<Teammate> {
    const third = await host.createProviderAsync("fake", "Third");
    host.adapter.limits.set(third.id, new UsageLimit(new Date(host.timer.now() + 9 * 3_600_000).toISOString()));
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", null, spare.id, Harness.Provider, "fake-large", null));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, alice.id));
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings("fake-small", null, null, main.id)));
    return await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { sustain: true, fallbacks: [new TeammateFallback(third.id, "fake-small")] }));
  }

  private static offerMoreOn(host: CoreHost, spare: Provider): void {
    const listModels = host.adapter.listModels.bind(host.adapter);
    host.adapter.listModels = (provider, refresh, workingDirectory, wait) => {
      const isSpare = provider?.id === spare.id;
      host.adapter.models = isSpare ? ["fake-large", "spare-only"] : ["fake-small"];
      host.adapter.speeds = isSpare ? { "fake-large": ["fast"], "spare-only": ["fast"] } : {};
      host.adapter.effortLevels = isSpare ? ["medium", "high", "max"] : ["medium", "high"];
      return listModels(provider, refresh, workingDirectory, wait);
    };
  }

  private static async askAsync(host: CoreHost, chat: Chat, text: string, ...teammates: Teammate[]): Promise<void> {
    await host.engine.sendAsync(new MessageSendParams(chat.id, text, null, null, [], teammates.map(t => t.id)));
    await host.engine.waitForIdle();
  }

  private static async listAsync(host: CoreHost, chat: Chat): Promise<readonly ChatReplySettings[]> {
    const response = await host.dispatcher.dispatch(new Request("r", MethodName.ChatReplySettingsList, new ChatListParams(chat.projectId).toJson()));
    return JsonReader.fromValue({ rows: response.payload }).readObjectArray("rows").map(t => ChatReplySettings.fromJson(t.toJson()))
      .filter(t => t.chatId === chat.id);
  }

  private static async ranAsync(host: CoreHost, chat: Chat): Promise<string | null> {
    const [settings] = await ReplySettingsReaderTests.listAsync(host, chat);
    return Object.isNullOrUndefined(settings?.ran) ? null : `${String(settings.ran.model)} ${String(settings.ran.effort)}`;
  }

  private static readAsync(host: CoreHost, token: string): Promise<Response> {
    return host.dispatcher.dispatch(new Request("r", MethodName.RunningSettingsRead, new RunningSettingsParams(token).toJson()));
  }

  private static textOf(listed: readonly ChatReplySettings[], teammates: readonly Teammate[]): string {
    return listed.map(t => [teammates.find(u => u.id === t.teammateId)?.name, t.requested.model, t.requested.effort, String(t.requested.speed),
      t.requested.mode,
      `[${t.chosen.join(",")}]`].join(" ")).join("|");
  }
}
