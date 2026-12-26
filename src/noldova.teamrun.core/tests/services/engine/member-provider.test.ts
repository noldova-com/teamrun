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
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, UsageLimit } from "@noldova/teamrun.core";
import {
  type Chat, type ChatMember, ChatListParams, ChatReplySettings, ChatMemberModeParams, ChatMemberParams, ChatMemberSettings, ChatMemberSettingsParams,
  ErrorCode, Harness, type Message, MessageAuthor, MessageListParams, MessageSendParams, MethodName, type Provider, ProviderEnabledParams, ProviderIdParams,
  ProviderListModelsParams, Request, type Teammate, TeammateCreateParams, TeammateFallback, TeammateIdParams, TeammateUpdateParams
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";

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
    await host.providers.deleteAsync(new ProviderIdParams(spare.id));
    const left = await host.chats.findMemberAsync(params);
    await MemberProviderTests.askAsync(host, chat, alice);

    Assert.isNotNull(before?.nativeSessionId ?? null);
    Assert.areEqual(JSON.stringify(before?.toJson()), JSON.stringify(kept?.toJson()));
    Assert.isNull(own?.settings ?? null);
    Assert.isNull(left?.settings ?? null);
    Assert.isNull(left?.nativeSessionId ?? null);
    Assert.areEqual(third.id, host.adapter.requests.at(-1)?.provider?.id);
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
  public async takesTheTeammatesOwnProviderAndThenItsListWhenTheChatsProviderRunsOutAndReturnsToTheChatsChoice(): Promise<void> {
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
    Assert.areEqual(`${spare.id} fake-large null`, MemberProviderTests.ranOn(host).split(",").at(-1));
    Assert.areEqual(JSON.stringify(chosen.settings?.toJson()),
      JSON.stringify((await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id)))?.settings?.toJson()));
  }

  @TestMethod
  public async letsNothingTakeOverForTheChatsProviderWithoutAListOrWithSustainOff(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare"),
      await host.createProviderAsync("fake", "Third")];
    host.adapter.limits.set(spare.id, new UsageLimit(null));
    for (const [sustain, fallbacks] of [[true, []], [false, [new TeammateFallback(third.id)]]] as const) {
      const alice = await MemberProviderTests.sustainedAsync(host, work, sustain, ...fallbacks);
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

  private static refusalAsync(host: CoreHost, chat: Chat, teammate: Teammate, settings: ChatMemberSettings): Promise<ServiceException> {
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
