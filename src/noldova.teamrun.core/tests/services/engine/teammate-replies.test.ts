/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ChatMemberModeParams, ChatMemberSettings, ChatMemberSettingsParams, ChatMemberParams, Harness, MessageSendParams, ProviderKind, type Teammate,
  TeammateCreateParams, TeammateIdParams, TeammateUpdateParams } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";

@TestClass
export class TeammateRepliesTests {
  @TestMethod
  public async asksForATeammatesChosenSpeedWithItsTurns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, "fast-model", null, "fast"));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada @Bob go", null, null, [], [ada.id, bob.id]));
    await host.engine.waitForIdle();

    Assert.areEqual("fast,null", host.adapter.requests.map(t => String(t.requested.speed)).join(","));
  }

  @TestMethod
  public async asksForATeammatesChosenContextWindowWithItsTurns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, "fake-small", null, null, null, 200_000));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada @Bob go", null, null, [], [ada.id, bob.id]));
    await host.engine.waitForIdle();

    Assert.areEqual("200000,null", host.adapter.requests.map(t => String(t.requested.contextWindow)).join(","));
  }

  @TestMethod
  public async asksForATeammatesChosenModeWithItsTurns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, null, null, null, "plan"));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));

    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada @Bob go", null, null, [], [ada.id, bob.id]));
    await host.engine.waitForIdle();

    Assert.areEqual("plan,null", host.adapter.requests.map(t => String(t.requested.mode)).join(","));
  }

  @TestMethod
  public async runsATeammateInTheModeItsChatChoseWhileItsProviderListsItOrLearnsItsModesAndInItsOwnOtherwiseEachTeammateKeepingItsOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan", "bypass"];
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, null, null, null, "plan"));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const choose = async (teammate: Teammate, mode: string | null): Promise<void> => {
      await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, teammate.id, mode));
    };
    const send = async (chatId: string): Promise<string> => {
      const before = host.adapter.requests.length;
      await host.engine.sendAsync(new MessageSendParams(chatId, "@Ada @Bob go", null, null, [], [ada.id, bob.id]));
      await host.engine.waitForIdle();
      return host.adapter.requests.slice(before).map(t => String(t.requested.mode)).join(",");
    };

    const joined = await send(chat.id);
    await choose(ada, "bypass");
    await choose(bob, "ask");
    const chosen = await send(chat.id);
    const elsewhere = await send(other.id);
    const listed = host.adapter.modeIds;
    const kind = host.adapter.descriptor;
    host.adapter.descriptor = ProviderKind.fromJson({ ...kind.toJson(), learnsModes: true });
    host.adapter.modeIds = [];
    const unread = await send(chat.id);
    host.adapter.modeIds = ["plan"];
    const learned = [await send(chat.id), await send(chat.id)].join(",");
    host.adapter.descriptor = kind;
    host.adapter.modeIds = listed;
    await choose(ada, "gone");
    const unlisted = await send(chat.id);
    await choose(ada, null);
    const cleared = await send(chat.id);

    Assert.areEqual(["plan,null", "bypass,ask", "plan,null", "bypass,ask", "bypass,ask,bypass,ask", "plan,ask", "plan,ask"].join("|"),
      [joined, chosen, elsewhere, unread, learned, unlisted, cleared].join("|"));
  }

  @TestMethod
  public async runsATeammateOnTheModelEffortAndSpeedItsChatChoseFillingLeftOutOnesFromItsOwnKeepingItsWindowOnlyOnItsOwnModelAndOnItsOwnSettingsElsewhere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    host.adapter.models = ["m1", "m2"];
    host.adapter.effortLevels = ["low", "medium", "high"];
    host.adapter.speeds = { m1: ["fast", "slow"], m2: ["fast"] };
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, "m1", "low", "fast", null, 200000));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, ada.id));
    const choose = async (settings: ChatMemberSettings | null): Promise<void> => {
      await host.chats.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, ada.id, settings));
    };
    const send = async (chatId: string): Promise<string> => {
      const before = host.adapter.requests.length;
      await host.engine.sendAsync(new MessageSendParams(chatId, "@Ada go", null, null, [], [ada.id]));
      await host.engine.waitForIdle();
      return host.adapter.requests.slice(before).map(t => [t.requested.model, t.requested.effort, t.requested.speed, t.requested.contextWindow].map(String).join(" "))
        .join(",");
    };

    const own = await send(chat.id);
    await choose(new ChatMemberSettings("m1", "high", "slow"));
    const sameModel = await send(chat.id);
    await choose(new ChatMemberSettings("m2", null));
    const otherModel = await send(chat.id);
    await choose(new ChatMemberSettings(null, "medium"));
    const effortOnly = await send(chat.id);
    const elsewhere = await send(other.id);
    await choose(null);
    const cleared = await send(chat.id);

    Assert.areEqual(["m1 low fast 200000", "m1 high slow 200000", "m2 low fast null", "m1 medium fast 200000", "m1 low fast 200000", "m1 low fast 200000"]
      .join("|"), [own, sameModel, otherModel, effortOnly, elsewhere, cleared].join("|"));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async runsAReplyThatWaitedOnTheAccountAndSettingsItWasPreparedWithWhenItsTeammateMovesOrIsDeletedMeanwhile(isDeleted: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const [first, second] = [await host.createProviderAsync(), await host.createProviderAsync("fake", "Second")];
    const listModels = host.adapter.listModels.bind(host.adapter);
    host.adapter.listModels = (provider, refresh, workingDirectory, wait) => {
      host.adapter.models = provider?.id === second.id ? ["fake-small"] : ["fake-small", "fake-large"];
      return listModels(provider, refresh, workingDirectory, wait);
    };
    const [ada, bob] = [await host.teammates.createAsync(new TeammateCreateParams("Ada", null, first.id, Harness.Provider, "fake-small", null)),
      await host.teammates.createAsync(new TeammateCreateParams("Bob", null, first.id, Harness.Provider, "fake-small", null))];
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, bob.id));
    await host.chats.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, bob.id, new ChatMemberSettings("fake-large", "high")));
    const [started, gate] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    host.adapter.holdTurn = () => {
      started.resolve();
      return gate.promise;
    };
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada @Bob go", null, null, [], [ada.id, bob.id]));
    await started.promise;

    if (isDeleted)
      await host.teammates.deleteAsync(new TeammateIdParams(bob.id));
    else
      await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { providerId: second.id }));
    const before = host.adapter.requests.length;
    gate.resolve();
    await host.engine.waitForIdle();

    Assert.areEqual(1, before);
    Assert.areEqual(`${first.id} fake-small null|${first.id} fake-large high`,
      host.adapter.requests.map(t => [t.provider?.id, t.requested.model, t.requested.effort].map(String).join(" ")).join("|"));
  }

  @TestMethod
  public async forgetsTheModelAndEffortAChatChoseForATeammateOnceItMovesToAnotherProvider(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const first = await host.createProviderAsync();
    const second = await host.createProviderAsync("fake", "Second");
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, first.id, Harness.Provider, "m1", null));
    const params = new ChatMemberParams(chat.id, ada.id);
    await host.chats.addMemberAsync(params);
    await host.chats.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, ada.id, new ChatMemberSettings("m2", "high")));

    await host.teammates.updateAsync(new TeammateUpdateParams(ada.id, "Ada", null, first.id, Harness.Provider, "m1", null));
    const kept = (await host.chats.findMemberAsync(params))?.settings?.model ?? null;
    await host.teammates.updateAsync(new TeammateUpdateParams(ada.id, "Ada", null, second.id, Harness.Provider, "m1", null));
    await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada go", null, null, [], [ada.id]));
    await host.engine.waitForIdle();

    Assert.areEqual("m2", kept);
    Assert.isNull((await host.chats.findMemberAsync(params))?.settings);
    Assert.areEqual("m1 null", host.adapter.requests.map(t => `${String(t.requested.model)} ${String(t.requested.effort)}`).join(","));
  }

  @TestMethod
  public async forgetsTheModeAChatChoseForATeammateOnceItMovesToAProviderOfAnotherKindEitherWay(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const other = new FakeProviderAdapter("other");
    host.registry.register(other);
    for (const adapter of [host.adapter, other]) {
      adapter.modeIds = ["ask", "bypassPermissions"];
      adapter.unrestrictedModes = ["bypassPermissions"];
    }
    const chat = await host.createChatAsync();
    const fake = await host.createProviderAsync();
    const moved = await host.createProviderAsync("other", "Other");
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, fake.id, Harness.Provider, null, null));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, ada.id));
    const modes: string[] = [];

    for (const provider of [moved, fake]) {
      await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, ada.id, "bypassPermissions"));
      await host.teammates.updateAsync(new TeammateUpdateParams(ada.id, "Ada", null, provider.id, Harness.Provider, null, null));
      const member = await host.chats.findMemberAsync(new ChatMemberParams(chat.id, ada.id));
      Assert.isNotNull(member);
      modes.push(String(member.mode));
      await host.engine.sendAsync(new MessageSendParams(chat.id, "@Ada go", null, null, [], [ada.id]));
      await host.engine.waitForIdle();
    }

    Assert.areEqual("null,null", modes.join(","));
    Assert.areEqual("null|null", [other.requests, host.adapter.requests].map(t => t.map(r => String(r.requested.mode)).join(",")).join("|"));
  }
}
