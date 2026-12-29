/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { SignInCheck, UsageLimit } from "@noldova/teamrun.core";
import {
  AuthStatus, type Chat, ChatMemberParams, DetailKind, Harness, MessageListParams, MessageSendParams, type Provider, ProviderContextWindows,
  ProviderEnabledParams, ProviderIdParams,
  type Teammate, TeammateCreateParams, TeammateFallback, TeammateMoveToParams, TeammateUpdateParams
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class ReplyAccountsTests {
  @TestMethod
  @TestData("off", "message", true)
  @TestData("off", "message", false)
  @TestData("off", "hand-off", true)
  @TestData("off", "hand-off", false)
  @TestData("off", "waiting", true)
  @TestData("off", "waiting", false)
  @TestData("out", "message", true)
  @TestData("out", "message", false)
  @TestData("out", "hand-off", true)
  @TestData("out", "hand-off", false)
  @TestData("out", "waiting", true)
  @TestData("out", "waiting", false)
  public async goesOnWithTheNextAccountWhenItsOwnIsTurnedOffOrSignedOut(how: string, way: string, moved: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const [work, spare, third] = await ReplyAccountsTests.providersAsync(host);
    const alice = await ReplyAccountsTests.teammateAsync(host, "Alice", third, []);
    const bob = await ReplyAccountsTests.teammateAsync(host, "Bob", work, [spare]);
    const chat = await ReplyAccountsTests.chatWithAsync(host, alice, bob);
    if (moved)
      host.adapter.limits.set(work.id, new UsageLimit(null));
    await ReplyAccountsTests.askAsync(host, chat, bob);
    host.adapter.limits.clear();
    const before = host.adapter.requests.length;
    if (way === "waiting")
      host.adapter.afterDetails = async (): Promise<void> => {
        if (host.adapter.requests.length === before + 1)
          await ReplyAccountsTests.loseAsync(host, work, how);
      };
    else
      await ReplyAccountsTests.loseAsync(host, work, how);
    if (way === "hand-off")
      host.adapter.turnTexts = [...host.adapter.requests.map(() => ["Working"]), ["@Bob over to you"], ["Done."]];

    await ReplyAccountsTests.askAsync(host, chat, ...way === "message" ? [bob] : way === "hand-off" ? [alice] : [alice, bob]);

    const why = how === "off" ? "is turned off" : "is signed out";
    Assert.areEqual(way === "message" ? "Spare fake-small" : "Third model-b,Spare fake-small",
      host.adapter.requests.slice(before).map(t => `${t.provider?.label} ${t.requested.model}`).join());
    Assert.areEqual(moved ? "Work is full, Bob goes on with Spare" : `Work ${why}, Bob goes on with Spare`, await ReplyAccountsTests.notesAsync(host, chat));
  }

  @TestMethod
  public async staysWhereItWasMovedOnPurposeWhenItsOwnAccountIsTurnedOff(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await ReplyAccountsTests.providersAsync(host);
    const bob = await ReplyAccountsTests.teammateAsync(host, "Bob", work, [spare, third]);
    const chat = await ReplyAccountsTests.chatWithAsync(host, bob);
    await host.engine.moveTeammatesAsync(new TeammateMoveToParams([bob.id], chat.id, third.id));
    await ReplyAccountsTests.loseAsync(host, work, "off");

    await ReplyAccountsTests.askAsync(host, chat, bob);

    Assert.areEqual("Third", host.adapter.requests.map(t => t.provider?.label).join());
  }

  @TestMethod
  @TestData("off", true, "@Bob can't reply while its provider \"Work\" is disabled. Enable the provider, or give @Bob another one.")
  @TestData("off", false, "@Bob can't reply while its provider \"Work\" is disabled. Enable the provider, or give @Bob another one.")
  @TestData("out", true, "Fake provider isn't signed in. Choose Providers to connect one.")
  public async refusesAMessageOnlyWhenNoAccountInTheListCanReply(how: string, sustain: boolean, refusal: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = await ReplyAccountsTests.providersAsync(host);
    const bob = await ReplyAccountsTests.teammateAsync(host, "Bob", work, [spare], sustain);
    const chat = await ReplyAccountsTests.chatWithAsync(host, bob);
    for (const provider of sustain ? [work, spare] : [work])
      await ReplyAccountsTests.loseAsync(host, provider, how);

    const refused = await Assert.throwsAsync(() => ReplyAccountsTests.askAsync(host, chat, bob), ServiceException);

    Assert.areEqual(refusal, refused.info.message);
    Assert.areEqual(0, host.adapter.requests.length);
  }

  @TestMethod
  @TestData("off", 1_000_000, 400_000)
  @TestData("off", 200_000, 200_000)
  @TestData("out", 1_000_000, 400_000)
  @TestData("removed", 1_000_000, 400_000)
  @TestData("removed", 200_000, 200_000)
  public async keepsItsContextWindowOnTheAccountThatTakesTheOneItLost(how: string, largest: number, expected: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = await ReplyAccountsTests.providersAsync(host);
    host.adapter.models = ["model-b", "fake-small"];
    host.adapter.contextWindows = { "model-b": new ProviderContextWindows([], 100_000, 1_000_000, false),
      "fake-small": new ProviderContextWindows([], null, largest, false) };
    const bob = await ReplyAccountsTests.teammateAsync(host, "Bob", work, [spare]);
    await host.teammates.updateAsync(TeammateUpdateParams.of(bob.id, { contextWindow: 400_000 }, work.id));
    const chat = await ReplyAccountsTests.chatWithAsync(host, bob);
    if (how === "removed")
      await host.engine.deleteProviderAsync(new ProviderIdParams(work.id));
    else
      await ReplyAccountsTests.loseAsync(host, work, how);

    await ReplyAccountsTests.askAsync(host, chat, bob);

    Assert.areEqual(`Spare fake-small ${expected}`,
      host.adapter.requests.map(t => `${t.provider?.label} ${t.requested.model} ${t.requested.contextWindow}`).join());
  }

  @TestMethod
  public async handsUsedUpWorkToATeammateThatWorksOnAnotherAccountThanItsOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    host.adapter.modeIds = ["bypass"];
    host.adapter.unrestrictedModes = ["bypass"];
    const [work, spare, third] = await ReplyAccountsTests.providersAsync(host);
    const bob = await ReplyAccountsTests.teammateAsync(host, "Bob", work, [spare]);
    const alice = await ReplyAccountsTests.teammateAsync(host, "Alice", third, []);
    const handing = await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { usageHandOffs: [bob.id] }));
    const chat = await ReplyAccountsTests.chatWithAsync(host, handing, bob);
    await ReplyAccountsTests.loseAsync(host, work, "off");
    host.adapter.limits.set(third.id, new UsageLimit(null));

    await ReplyAccountsTests.askAsync(host, chat, handing);
    await ReplyAccountsTests.askAsync(host, chat, handing);

    Assert.areEqual("Third,Spare", host.adapter.requests.map(t => t.provider?.label).join());
  }

  private static async providersAsync(host: CoreHost): Promise<readonly [Provider, Provider, Provider]> {
    return [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare"), await host.createProviderAsync("fake", "Third")];
  }

  private static async teammateAsync(host: CoreHost, name: string, own: Provider, entries: readonly Provider[], sustain: boolean = true): Promise<Teammate> {
    const { id } = await host.teammates.createAsync(new TeammateCreateParams(name, null, own.id, Harness.Provider, "model-b", "low"));
    const fallbacks = entries.map(t => new TeammateFallback(t.id, "fake-small", "low"));
    return host.teammates.updateAsync(TeammateUpdateParams.of(id, { sustain, fallbacks }));
  }

  private static async chatWithAsync(host: CoreHost, ...members: readonly Teammate[]): Promise<Chat> {
    const chat = await host.createChatAsync();
    for (const member of members)
      await host.chats.addMemberAsync(new ChatMemberParams(chat.id, member.id));
    return chat;
  }

  private static async loseAsync(host: CoreHost, provider: Provider, how: string): Promise<void> {
    if (how === "off") {
      await host.providers.setEnabledAsync(new ProviderEnabledParams(provider.id, false));
      return;
    }
    const { signInCheck } = host.adapter;
    host.adapter.signedIn = false;
    host.adapter.signInCheck = new SignInCheck(AuthStatus.LoggedOut, null, null, null);
    await host.providers.checkAsync(new ProviderIdParams(provider.id));
    host.adapter.signInCheck = signInCheck;
  }

  private static async askAsync(host: CoreHost, chat: Chat, ...asked: readonly Teammate[]): Promise<void> {
    await host.engine.sendAsync(new MessageSendParams(chat.id, `${asked.map(t => `@${t.name}`).join(" ")} go on`, null, null, [], asked.map(t => t.id)));
    await host.engine.waitForIdle();
  }

  private static async notesAsync(host: CoreHost, chat: Chat): Promise<string> {
    return (await host.messages.listAsync(new MessageListParams(chat.id, null))).flatMap(t => t.details)
      .filter(t => t.kind === DetailKind.Note && t.text.includes("goes on with")).map(t => t.text).join("|");
  }
}
