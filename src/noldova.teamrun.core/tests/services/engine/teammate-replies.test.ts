/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatMemberModeParams, ChatMemberSettings, ChatMemberSettingsParams, ConversationMemberParams, Harness, MessageSendParams, type Teammate,
  TeammateCreateParams, TeammateUpdateParams } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";

@TestClass
export class TeammateRepliesTests {
  @TestMethod
  public async asksForATeammatesChosenSpeedWithItsTurns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const provider = await host.createProviderAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, "fast-model", null, "fast"));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));

    await host.engine.sendAsync(new MessageSendParams(conversation.id, "@Ada @Bob go", null, null, [], [ada.id, bob.id]));
    await host.engine.waitForIdle();

    Assert.areEqual("fast,null", host.adapter.requests.map(t => String(t.requested.speed)).join(","));
  }

  @TestMethod
  public async asksForATeammatesChosenContextWindowWithItsTurns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const provider = await host.createProviderAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, "fake-small", null, null, null, 200_000));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));

    await host.engine.sendAsync(new MessageSendParams(conversation.id, "@Ada @Bob go", null, null, [], [ada.id, bob.id]));
    await host.engine.waitForIdle();

    Assert.areEqual("200000,null", host.adapter.requests.map(t => String(t.requested.contextWindow)).join(","));
  }

  @TestMethod
  public async asksForATeammatesChosenModeWithItsTurns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const provider = await host.createProviderAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, null, null, null, "plan"));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));

    await host.engine.sendAsync(new MessageSendParams(conversation.id, "@Ada @Bob go", null, null, [], [ada.id, bob.id]));
    await host.engine.waitForIdle();

    Assert.areEqual("plan,null", host.adapter.requests.map(t => String(t.requested.mode)).join(","));
  }

  @TestMethod
  public async runsATeammateInTheModeItsChatChoseWhileItsProviderListsItAndInItsOwnOtherwiseEachTeammateKeepingItsOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["ask", "plan", "bypass"];
    const conversation = await host.createConversationAsync();
    const other = await host.createConversationAsync();
    const provider = await host.createProviderAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, null, null, null, "plan"));
    const bob = await host.teammates.createAsync(new TeammateCreateParams("Bob", null, provider.id, Harness.Provider, null, null));
    const choose = async (teammate: Teammate, mode: string | null): Promise<void> => {
      await host.conversations.setMemberModeAsync(new ChatMemberModeParams(conversation.id, teammate.id, mode));
    };
    const send = async (chatId: string): Promise<string> => {
      const before = host.adapter.requests.length;
      await host.engine.sendAsync(new MessageSendParams(chatId, "@Ada @Bob go", null, null, [], [ada.id, bob.id]));
      await host.engine.waitForIdle();
      return host.adapter.requests.slice(before).map(t => String(t.requested.mode)).join(",");
    };

    const joined = await send(conversation.id);
    await choose(ada, "bypass");
    await choose(bob, "ask");
    const chosen = await send(conversation.id);
    const elsewhere = await send(other.id);
    await choose(ada, "gone");
    const unlisted = await send(conversation.id);
    await choose(ada, null);
    const cleared = await send(conversation.id);

    Assert.areEqual(["plan,null", "bypass,ask", "plan,null", "plan,ask", "plan,ask"].join("|"), [joined, chosen, elsewhere, unlisted, cleared].join("|"));
  }

  @TestMethod
  public async runsATeammateOnTheModelEffortAndSpeedItsChatChoseFillingLeftOutOnesFromItsOwnKeepingItsWindowOnlyOnItsOwnModelAndOnItsOwnSettingsElsewhere(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const other = await host.createConversationAsync();
    const provider = await host.createProviderAsync();
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, provider.id, Harness.Provider, "m1", "low", "fast", null, 200000));
    await host.conversations.addMemberAsync(new ConversationMemberParams(conversation.id, ada.id));
    const choose = async (settings: ChatMemberSettings | null): Promise<void> => {
      await host.conversations.setMemberSettingsAsync(new ChatMemberSettingsParams(conversation.id, ada.id, settings));
    };
    const send = async (chatId: string): Promise<string> => {
      const before = host.adapter.requests.length;
      await host.engine.sendAsync(new MessageSendParams(chatId, "@Ada go", null, null, [], [ada.id]));
      await host.engine.waitForIdle();
      return host.adapter.requests.slice(before).map(t => [t.requested.model, t.requested.effort, t.requested.speed, t.requested.contextWindow].map(String).join(" "))
        .join(",");
    };

    const own = await send(conversation.id);
    await choose(new ChatMemberSettings("m1", "high", "slow"));
    const sameModel = await send(conversation.id);
    await choose(new ChatMemberSettings("m2", null));
    const otherModel = await send(conversation.id);
    await choose(new ChatMemberSettings(null, "medium"));
    const effortOnly = await send(conversation.id);
    const elsewhere = await send(other.id);
    await choose(null);
    const cleared = await send(conversation.id);

    Assert.areEqual(["m1 low fast 200000", "m1 high slow 200000", "m2 low fast null", "m1 medium fast 200000", "m1 low fast 200000", "m1 low fast 200000"]
      .join("|"), [own, sameModel, otherModel, effortOnly, elsewhere, cleared].join("|"));
  }

  @TestMethod
  public async forgetsTheModelAndEffortAChatChoseForATeammateOnceItMovesToAnotherProvider(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const conversation = await host.createConversationAsync();
    const first = await host.createProviderAsync();
    const second = await host.createProviderAsync("fake", "Second");
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, first.id, Harness.Provider, "m1", null));
    const params = new ConversationMemberParams(conversation.id, ada.id);
    await host.conversations.addMemberAsync(params);
    await host.conversations.setMemberSettingsAsync(new ChatMemberSettingsParams(conversation.id, ada.id, new ChatMemberSettings("m2", "high")));

    await host.teammates.updateAsync(new TeammateUpdateParams(ada.id, "Ada", null, first.id, Harness.Provider, "m1", null));
    const kept = (await host.conversations.findMemberAsync(params))?.settings?.model ?? null;
    await host.teammates.updateAsync(new TeammateUpdateParams(ada.id, "Ada", null, second.id, Harness.Provider, "m1", null));
    await host.engine.sendAsync(new MessageSendParams(conversation.id, "@Ada go", null, null, [], [ada.id]));
    await host.engine.waitForIdle();

    Assert.areEqual("m2", kept);
    Assert.isNull((await host.conversations.findMemberAsync(params))?.settings);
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
    const conversation = await host.createConversationAsync();
    const fake = await host.createProviderAsync();
    const moved = await host.createProviderAsync("other", "Other");
    const ada = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, fake.id, Harness.Provider, null, null));
    await host.conversations.addMemberAsync(new ConversationMemberParams(conversation.id, ada.id));
    const modes: string[] = [];

    for (const provider of [moved, fake]) {
      await host.conversations.setMemberModeAsync(new ChatMemberModeParams(conversation.id, ada.id, "bypassPermissions"));
      await host.teammates.updateAsync(new TeammateUpdateParams(ada.id, "Ada", null, provider.id, Harness.Provider, null, null));
      modes.push(String((await host.conversations.findMemberAsync(new ConversationMemberParams(conversation.id, ada.id)))!.mode));
      await host.engine.sendAsync(new MessageSendParams(conversation.id, "@Ada go", null, null, [], [ada.id]));
      await host.engine.waitForIdle();
    }

    Assert.areEqual("null,null", modes.join(","));
    Assert.areEqual("null|null", [other.requests, host.adapter.requests].map(t => t.map(r => String(r.requested.mode)).join(",")).join("|"));
  }
}
