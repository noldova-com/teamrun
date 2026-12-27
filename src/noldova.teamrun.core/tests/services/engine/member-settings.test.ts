/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources } from "@noldova/teamrun.core";
import {
  ChatMember, ChatMemberSettings, ChatMemberSettingsParams, ChatMemberParams, ErrorCode, EventName, Harness, type Message, MessageAuthor, MessageListParams, MessageSendParams,
  MethodName, ProviderIdParams, ProviderListModelsParams, Request, Resources as ProtocolResources, type Response, SenderEnvironment, Teammate, TeammateCreateParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import { StoredEffort } from "../../fixtures/stored-effort.fixture.js";

@TestClass
export class MemberSettingsTests {
  @TestMethod
  public async skipsHistoryAndMessageEventsWhenTheStoredChoiceIsUnchanged(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.speeds = { "fake-large": ["fast"] };
    const chat = await host.createChatAsync();
    const alice = await MemberSettingsTests.teammateAsync(host, "Alice");
    await MemberSettingsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    const before = host.listener.count(EventName.MessageCreated);
    const choices = [null, new ChatMemberSettings(null, null), new ChatMemberSettings("fake-large", null),
      new ChatMemberSettings("fake-large", "high"), new ChatMemberSettings("fake-large", "high", "fast"), null];

    for (const choice of choices) {
      const params = new ChatMemberSettingsParams(chat.id, alice.id, choice);
      const member = await host.engine.setMemberSettingsAsync(params);
      const repeated = ChatMember.fromJson((await MemberSettingsTests.dispatchAsync(host, params)).payload);
      Assert.areEqual(JSON.stringify(member.toJson()), JSON.stringify(repeated.toJson()));
    }

    Assert.areEqual(4, host.listener.count(EventName.MessageCreated) - before);
    Assert.areEqual(4, (await MemberSettingsTests.chatAsync(host, chat.id)).filter(t => t.author === MessageAuthor.TeamRun).length);
  }

  @TestMethod
  public async setsATeammatesModelAndEffortForTheChatPostsALineAndRunsItsNextTurnWithThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.speeds = { "fake-large": ["fast"] };
    host.adapter.modelNames = { "fake-large": "Fake Large" };
    const chat = await host.createChatAsync();
    const alice = await MemberSettingsTests.teammateAsync(host, "Alice");
    await MemberSettingsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    const before = host.listener.count(EventName.MessageCreated);

    const member = await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings("fake-large", "high", "fast")));
    await MemberSettingsTests.askAsync(host, chat.id, "@Alice shorten them", alice);
    const line = (await MemberSettingsTests.chatAsync(host, chat.id)).find(t => t.author === MessageAuthor.TeamRun);

    Assert.areEqual("fake-large high fast", [member.settings?.model, member.settings?.effort, member.settings?.speed].join(" "));
    Assert.areEqual(Resources.formatMemberSettings("Alice", null, "Fake Large", "High", "Fast", false), line?.details[0]?.text);
    Assert.areEqual("You set Alice's model Fake Large, effort High, speed Fast for this chat.", line?.details[0]?.text);
    Assert.areEqual(JSON.stringify({ source: ProtocolResources.memberSettingsSource, teammateId: alice.id, teammateName: "Alice", byTeammateId: null, byName: null,
      settings: { model: "fake-large", effort: "high", speed: "fast" }, names: { model: "Fake Large", effort: "High", speed: "Fast" } }), JSON.stringify(line?.details[0]?.payload));
    Assert.isTrue(host.listener.count(EventName.MessageCreated) > before);
    const request = host.adapter.requests.at(-1);
    Assert.areEqual("fake-large high fast", [request?.requested.model, request?.requested.effort, request?.requested.speed].join(" "));
  }

  @TestMethod
  public async clearsTheSettingsWhenNoneOrOnlyEmptyOnesAreGivenAndSaysSoInTheLine(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await MemberSettingsTests.teammateAsync(host, "Alice");
    await MemberSettingsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, "high")));

    const cleared = await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, null));
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, "medium")));
    const empty = await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, null, null)));
    const lines = (await MemberSettingsTests.chatAsync(host, chat.id)).filter(t => t.author === MessageAuthor.TeamRun).map(t => t.details[0]?.text);

    Assert.isNull(cleared.settings);
    Assert.isNull(empty.settings);
    Assert.areEqual([Resources.formatMemberSettings("Alice", null, null, "High", null, false), Resources.formatMemberSettings("Alice", null, null, null, null, true),
      Resources.formatMemberSettings("Alice", null, null, "Medium", null, false), "You changed Alice back to their own settings in this chat."].join("|"), lines.join("|"));
  }

  @TestMethod
  public async checksAnEffortOnlyChoiceAgainstTheTeammatesOwnModelAndRunsItsNextTurnWithItsOwnModelAndSpeed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.speeds = { "fake-large": ["fast"] };
    const chat = await host.createChatAsync();
    const provider = await host.providerOfAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", "Alice's role", provider.id, Harness.Provider, "fake-large", "medium", "fast"));
    await MemberSettingsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);

    const member = await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, "high")));
    await MemberSettingsTests.askAsync(host, chat.id, "@Alice shorten them", alice);
    const line = (await MemberSettingsTests.chatAsync(host, chat.id)).find(t => t.author === MessageAuthor.TeamRun);

    Assert.areEqual("null high null", [member.settings?.model, member.settings?.effort, member.settings?.speed].map(String).join(" "));
    Assert.areEqual("You set Alice's effort High for this chat.", line?.details[0]?.text);
    const request = host.adapter.requests.at(-1);
    Assert.areEqual("fake-large high fast", [request?.requested.model, request?.requested.effort, request?.requested.speed].join(" "));
  }

  @TestMethod
  public async checksAModelOnlyChoiceWithTheTeammatesOwnEffortAndSpeedAndRefusesAModelThatDoesNotOfferThemSayingTheyAreItsOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.speeds = { "fake-large": ["fast"] };
    const chat = await host.createChatAsync();
    const provider = await host.providerOfAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", "Alice's role", provider.id, Harness.Provider, "fake-large", "medium", "fast"));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", "Bob's role", provider.id, Harness.Provider, "fake-small", "high"));
    const carol = await host.teammates.createAsync(new TeammateCreateParams("Carol", "Carol's role", provider.id, Harness.Provider, "fake-small", "max"));
    await MemberSettingsTests.askAsync(host, chat.id, "@Alice @Bob @Carol write the release notes", alice, bob, carol);

    const refused = await MemberSettingsTests.dispatchAsync(host, new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings("fake-small", null)));
    const ownEffort = await MemberSettingsTests.dispatchAsync(host, new ChatMemberSettingsParams(chat.id, carol.id, new ChatMemberSettings("fake-large", null)));
    const kept = await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, bob.id, new ChatMemberSettings("fake-large", null)));
    await MemberSettingsTests.askAsync(host, chat.id, "@Bob shorten them", bob);

    Assert.areEqual(ErrorCode.InvalidParams, refused.info?.name);
    Assert.areEqual(Resources.formatSpeedNotOffered("fake-small", "fast", [], true), refused.info?.message);
    Assert.areEqual("fake-small has no speeds, so not the teammate's own speed fast.", refused.info?.message);
    Assert.areEqual("fake-large doesn't offer the teammate's own effort max; it offers medium, high.", ownEffort.info?.message);
    Assert.areEqual("fake-small takes no effort, so not the teammate's own effort max.", Resources.formatEffortNotOffered("fake-small", "max", [], true));
    Assert.areEqual("fake-large doesn't offer the teammate's own speed slow; it offers fast.", Resources.formatSpeedNotOffered("fake-large", "slow", ["fast"], true));
    const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id));
    Assert.isNotNull(member);
    Assert.isNull(member.settings);
    Assert.areEqual("fake-large null null", [kept.settings?.model, kept.settings?.effort, kept.settings?.speed].map(String).join(" "));
    const request = host.adapter.requests.at(-1);
    Assert.areEqual("fake-large high null", [request?.requested.model, request?.requested.effort, request?.requested.speed].map(String).join(" "));
  }

  @TestMethod
  public async setsAModelWithoutTheTeammatesOwnEffortAndSpeedAtTheModelsDefaultsAndRunsItsNextTurnWithNeither(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.speeds = { "fake-large": ["fast"] };
    const chat = await host.createChatAsync();
    const provider = await host.providerOfAsync();
    const alice = await host.teammates.createAsync(new TeammateCreateParams("Alice", "Role", provider.id, Harness.Provider, "fake-large", "max", "fast"));
    await MemberSettingsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    const choices = [new ChatMemberSettings("fake-small", null, null, null, true, true), new ChatMemberSettings("fake-small", null, null, null, true, true),
      new ChatMemberSettings("fake-large", null, null, null, true), new ChatMemberSettings(null, "high", null, null, false, true),
      new ChatMemberSettings(null, null, null, null, true, true)];
    const ran: string[] = [];

    for (const choice of choices) {
      const answer = await MemberSettingsTests.dispatchAsync(host, new ChatMemberSettingsParams(chat.id, alice.id, choice));
      Assert.areEqual(JSON.stringify(choice.toJson()), JSON.stringify(ChatMember.fromJson(answer.payload).settings?.toJson()));
      await MemberSettingsTests.askAsync(host, chat.id, "@Alice shorten them", alice);
      const requested = host.adapter.requests.at(-1)?.requested;
      ran.push([requested?.model, requested?.effort, requested?.speed].map(String).join(" "));
    }
    const lines = (await MemberSettingsTests.chatAsync(host, chat.id)).filter(t => t.author === MessageAuthor.TeamRun).map(t => t.details[0]?.text);

    Assert.areEqual("fake-small null null|fake-small null null|fake-large null fast|fake-large high null|fake-large null null", ran.join("|"));
    Assert.areEqual(["You set Alice's model fake-small, effort Model default for this chat.",
      "You set Alice's model fake-large, effort Model default for this chat.", "You set Alice's effort High, speed Model default for this chat.",
      "You set Alice's effort Model default, speed Model default for this chat."].join("|"), lines.join("|"));
  }

  @TestMethod
  public async refusesAModelEffortOrSpeedTheProviderDoesNotOfferWithAReasonAndChangesNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.speeds = { "fake-small": ["fast"] };
    const chat = await host.createChatAsync();
    const alice = await MemberSettingsTests.teammateAsync(host, "Alice");
    await MemberSettingsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    const before = (await MemberSettingsTests.chatAsync(host, chat.id)).length;

    const refusals = [
      await MemberSettingsTests.dispatchAsync(host, new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings("fake-huge", null))),
      await MemberSettingsTests.dispatchAsync(host, new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, "max"))),
      await MemberSettingsTests.dispatchAsync(host, new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, null, "slow"))),
      await MemberSettingsTests.dispatchAsync(host, new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings("fake-large", null, "fast")))
    ];

    Assert.areEqual([ErrorCode.InvalidParams, ErrorCode.InvalidParams, ErrorCode.InvalidParams, ErrorCode.InvalidParams].join(","), refusals.map(t => t.info?.name).join(","));
    Assert.areEqual([Resources.formatModelNotOffered("fake", "fake-huge", ["fake-small", "fake-large"]), Resources.formatEffortNotOffered("fake-small", "max", ["medium", "high"]),
      Resources.formatSpeedNotOffered("fake-small", "slow", ["fast"]), Resources.formatSpeedNotOffered("fake-large", "fast", [])].join("|"),
    refusals.map(t => t.info?.message).join("|"));
    Assert.areEqual("fake doesn't offer the model fake-huge; it offers fake-small, fake-large.", Resources.formatModelNotOffered("fake", "fake-huge", ["fake-small", "fake-large"]));
    Assert.areEqual("fake-large has no speeds, so not fast.", Resources.formatSpeedNotOffered("fake-large", "fast", []));
    const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, alice.id));
    Assert.isNotNull(member);
    Assert.isNull(member.settings);
    Assert.areEqual(before, (await MemberSettingsTests.chatAsync(host, chat.id)).length);
  }

  @TestMethod
  public async refusesAnEffortForAModelThatTakesNoneButLetsAnyEffortThroughWhenTheModelListsNoLevels(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await MemberSettingsTests.teammateAsync(host, "Alice");
    await MemberSettingsTests.askAsync(host, chat.id, "@Alice write the release notes", alice);
    host.adapter.effortLevels = [];

    const refused = await MemberSettingsTests.dispatchAsync(host, new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, "high")));
    host.adapter.effortLevels = null;
    const kept = await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings(null, "turbo")));

    Assert.areEqual(Resources.formatEffortNotOffered("fake-small", "high", []), refused.info?.message);
    Assert.areEqual("fake-small takes no effort, so not high.", refused.info?.message);
    Assert.areEqual("turbo", kept.settings?.effort);
  }

  @TestMethod
  public async storesTheSettingsUncheckedWhenTheProviderCannotSayWhatItOffers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const alice = await MemberSettingsTests.teammateAsync(host, "Alice");
    const odd = await host.teammates.createAsync(new TeammateCreateParams("Odd", "Odd's role", (await host.providerOfAsync()).id, Harness.Provider, "retired-model", null));
    host.registry.register(new FakeProviderAdapter("other"));
    const outside = await host.teammates.createAsync(new TeammateCreateParams("Outside", "Outside's role", (await host.providerOfAsync("other")).id, Harness.Provider, null, null));
    const gone = await host.createProviderAsync("fake", "gone");
    const orphan = await host.teammates.createAsync(new TeammateCreateParams("Orphan", "Orphan's role", gone.id, Harness.Provider, null, null));
    for (const teammate of [alice, odd, outside, orphan])
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, teammate.id));
    await host.providers.deleteAsync(new ProviderIdParams(gone.id));
    host.registry.unregister("other");
    const odds = new ChatMemberSettings(null, "max", "slow");
    const stored: (string | null)[] = [];

    host.adapter.listModelsFailure = new Error("offline");
    stored.push(await StoredEffort.ofAsync(host, chat.id, alice.id, odds));
    host.adapter.listModelsFailure = null;
    host.adapter.listModelsPartial = true;
    stored.push(await StoredEffort.ofAsync(host, chat.id, alice.id, odds));
    host.adapter.listModelsPartial = false;
    host.adapter.models = [];
    stored.push(await StoredEffort.ofAsync(host, chat.id, alice.id, odds));
    host.adapter.models = ["fake-small", "fake-large"];
    for (const teammate of [odd, outside, orphan])
      stored.push(await StoredEffort.ofAsync(host, chat.id, teammate.id, odds));

    Assert.areEqual("max,max,max,max,max,max", stored.join(","));
  }

  @TestMethod
  public async letsATeammateSetAnothersFromItsTurnNamingItInTheLineAndRefusesAnotherChatAnEndedTurnAndAnOutsider(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const alice = await MemberSettingsTests.teammateAsync(host, "Alice");
    const bob = await MemberSettingsTests.teammateAsync(host, "Bob");
    const carol = await MemberSettingsTests.teammateAsync(host, "Carol");
    await MemberSettingsTests.askAsync(host, chat.id, "@Bob draft it", bob);
    const refusals: (string | undefined)[] = [];
    const tokens: (string | null)[] = [];
    host.adapter.holdTurn = async request => {
      const token = SenderEnvironment.read(request.environment);
      tokens.push(token);
      if (Object.isNull(token) || request.instructions?.startsWith("Alice") !== true)
        return;
      await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, bob.id, new ChatMemberSettings("fake-large", null), token));
      const repeated = await MemberSettingsTests.dispatchAsync(host, new ChatMemberSettingsParams(chat.id, bob.id, new ChatMemberSettings("fake-large", null), token));
      Assert.areEqual("fake-large", ChatMember.fromJson(repeated.payload).settings?.model);
      for (const params of [new ChatMemberSettingsParams(other.id, bob.id, new ChatMemberSettings("fake-large", null), token),
        new ChatMemberSettingsParams(chat.id, carol.id, new ChatMemberSettings("fake-large", null), token),
        new ChatMemberSettingsParams(chat.id, "nobody", new ChatMemberSettings("fake-large", null), token)])
        refusals.push((await MemberSettingsTests.dispatchAsync(host, params)).info?.name);
    };

    await MemberSettingsTests.askAsync(host, chat.id, "@Alice tidy up", alice);
    const held = tokens.at(-1);
    if (Object.isNullOrUndefined(held))
      throw new Error("Alice's turn carried no sender token.");
    const ended = await MemberSettingsTests.dispatchAsync(host, new ChatMemberSettingsParams(chat.id, bob.id, null, held));
    const line = (await MemberSettingsTests.chatAsync(host, chat.id)).find(t => t.author === MessageAuthor.TeamRun);

    Assert.areEqual(JSON.stringify({ source: ProtocolResources.memberSettingsSource, teammateId: bob.id, teammateName: "Bob", byTeammateId: alice.id, byName: "Alice",
      settings: { model: "fake-large", effort: null, speed: null }, names: { model: "fake-large", effort: null, speed: null } }), JSON.stringify(line?.details[0]?.payload));
    Assert.areEqual("Alice set Bob's model fake-large for this chat.", line?.details[0]?.text);
    Assert.areEqual(1, (await MemberSettingsTests.chatAsync(host, chat.id)).filter(t => t.author === MessageAuthor.TeamRun).length);
    Assert.areEqual([ErrorCode.InvalidParams, ErrorCode.InvalidParams, ErrorCode.NotFound].join(","), refusals.join(","));
    Assert.areEqual(ErrorCode.Unauthorized, ended.info?.name);
    Assert.areEqual("fake-large", (await host.chats.findMemberAsync(new ChatMemberParams(chat.id, bob.id)))?.settings?.model);
  }

  @TestMethod
  public async setsAModelGivenByAMovingNameAsItsExactIdSaysSoInTheLineAndKeepsRepliesOnItWhenTheNameMoves(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.models = ["opus-5"];
    host.adapter.movingIds = { "opus-5": ["opus"] };
    const chat = await host.createChatAsync();
    const provider = await host.providerOfAsync();
    const alice = await MemberSettingsTests.teammateAsync(host, "Alice");
    const bob = Teammate.fromJson((await host.dispatcher.dispatch(new Request("r", MethodName.TeammateCreate,
      JsonReader.toJsonValue(new TeammateCreateParams("Bob", "Bob's role", provider.id, Harness.Provider, "opus", null).toJson())))).payload);
    await MemberSettingsTests.askAsync(host, chat.id, "@Alice @Bob write the release notes", alice, bob);

    const member = ChatMember.fromJson((await MemberSettingsTests.dispatchAsync(host, new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings("opus", "high")))).payload);
    await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, alice.id, new ChatMemberSettings("opus-5", "high")));
    Assert.areEqual(1, (await MemberSettingsTests.chatAsync(host, chat.id)).filter(t => t.author === MessageAuthor.TeamRun).length);
    const line = (await MemberSettingsTests.chatAsync(host, chat.id)).find(t => t.author === MessageAuthor.TeamRun);
    host.adapter.models = ["opus-6", "opus-5"];
    host.adapter.movingIds = { "opus-6": ["opus"] };
    await host.kinds.modelCatalogAsync(new ProviderListModelsParams("fake", provider.id));
    const before = host.adapter.requests.length;
    await MemberSettingsTests.askAsync(host, chat.id, "@Alice @Bob shorten them", alice, bob);

    Assert.areEqual("opus-5", member.settings?.model);
    Assert.areEqual(Resources.formatMemberSettings("Alice", null, "opus-5", "High", null, false), line?.details[0]?.text);
    Assert.areEqual("opus-5,opus-5", host.adapter.requests.slice(before).map(t => t.requested.model).join(","));
  }

  private static async teammateAsync(host: CoreHost, name: string): Promise<Teammate> {
    return await host.teammates.createAsync(new TeammateCreateParams(name, `${name}'s role`, (await host.providerOfAsync()).id, Harness.Provider, null, null));
  }

  private static async askAsync(host: CoreHost, chatId: string, text: string, ...teammates: Teammate[]): Promise<void> {
    await host.engine.sendAsync(new MessageSendParams(chatId, text, null, null, [], teammates.map(t => t.id)));
    await host.engine.waitForIdle();
  }

  private static chatAsync(host: CoreHost, chatId: string): Promise<readonly Message[]> {
    return host.messages.listAsync(new MessageListParams(chatId, null));
  }

  private static async dispatchAsync(host: CoreHost, params: ChatMemberSettingsParams): Promise<Response> {
    return await host.dispatcher.dispatch(new Request("r", MethodName.ChatSetMemberSettings, JsonReader.toJsonValue(params.toJson())));
  }
}
