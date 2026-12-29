/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { UsageLimit } from "@noldova/teamrun.core";
import {
  AccountOrder, type Chat, DetailKind, Harness, MessageListParams, MessageSendParams, PlanWindow, PlanWindowName, type Provider, ProviderEnabledParams,
  ProviderIdParams, type Teammate, TeammateCreateParams, TeammateFallback, TeammateUpdateParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class SwitchedOffOrderTests {
  @TestMethod
  @TestData("none")
  @TestData("off")
  @TestData("switched off after use")
  public async goesOnWithEachTeammatesOwnListAfterALimitAndStaysThereOnceTheOwnAccountHasUsage(state: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await SwitchedOffOrderTests.arrangeAsync(host, state);
    const alice = await SwitchedOffOrderTests.teammateAsync(host, "Alice", work, [spare, third]);
    const bob = await SwitchedOffOrderTests.teammateAsync(host, "Bob", work, [third, spare]);
    const chat = await host.createChatAsync();

    host.adapter.limits.set(work.id, new UsageLimit(null));
    await SwitchedOffOrderTests.askAsync(host, chat, alice);
    await SwitchedOffOrderTests.askAsync(host, chat, bob);
    host.adapter.limits.clear();
    host.timer.advance(1_000);
    host.planUsage.record("fake", work.id, [new PlanWindow(PlanWindowName.Weekly, 10, null)], new Date(host.timer.now()).toISOString());
    await SwitchedOffOrderTests.askAsync(host, chat, alice);

    Assert.areEqual("Work fake-large,Spare fake-small,Third fake-small,Spare fake-small\nMoved,Completed,Completed,Completed\n"
      + "Work is full, Alice goes on with Spare\nWork is full, Bob goes on with Third",
      await SwitchedOffOrderTests.shownAsync(host, chat));
  }

  @TestMethod
  @TestData("none")
  @TestData("off")
  @TestData("switched off after use")
  public async takesTheEntryThatResetsSoonestOnlyForTheTeammateThatAsksForIt(state: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await SwitchedOffOrderTests.arrangeAsync(host, state);
    for (const [account, hours] of [[spare, 5], [third, 2]] as const)
      host.planUsage.record("fake", account.id, [new PlanWindow(PlanWindowName.Weekly, 10, new Date(host.timer.now() + hours * 3_600_000).toISOString())],
        new Date(host.timer.now()).toISOString());
    const alice = await SwitchedOffOrderTests.teammateAsync(host, "Alice", work, [spare, third], true);
    const bob = await SwitchedOffOrderTests.teammateAsync(host, "Bob", work, [spare, third]);
    const chat = await host.createChatAsync();

    host.adapter.limits.set(work.id, new UsageLimit(null));
    await SwitchedOffOrderTests.askAsync(host, chat, alice);
    await SwitchedOffOrderTests.askAsync(host, chat, bob);

    Assert.areEqual("Work fake-large,Third fake-small,Spare fake-small\nMoved,Completed,Completed\n"
      + "Work is full, Alice goes on with Third\nWork is full, Bob goes on with Spare",
      await SwitchedOffOrderTests.shownAsync(host, chat));
  }

  @TestMethod
  @TestData("none")
  @TestData("off")
  @TestData("switched off after use")
  public async keepsEachTeammateOnItsOwnAccountAndStopsOneWithoutAList(state: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare] = await SwitchedOffOrderTests.arrangeAsync(host, state);
    const alice = await SwitchedOffOrderTests.teammateAsync(host, "Alice", work);
    const bob = await SwitchedOffOrderTests.teammateAsync(host, "Bob", spare);
    const chat = await host.createChatAsync();

    await SwitchedOffOrderTests.askAsync(host, chat, alice);
    await SwitchedOffOrderTests.askAsync(host, chat, bob);
    host.adapter.limits.set(work.id, new UsageLimit(null));
    await SwitchedOffOrderTests.askAsync(host, chat, alice);

    Assert.areEqual("Work fake-large,Spare fake-large,Work fake-large\nCompleted,Completed,Failed\n"
      + "Stopped: Fake provider · Work reached its usage limit. The provider said: Fixture reached its usage limit",
      await SwitchedOffOrderTests.shownAsync(host, chat));
  }

  @TestMethod
  @TestData("none")
  @TestData("off")
  @TestData("switched off after use")
  public async goesOnWithTheListWhileTheOwnAccountIsTurnedOffAndStaysThereOnceItIsOn(state: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [work, spare, third] = await SwitchedOffOrderTests.arrangeAsync(host, state);
    const alice = await SwitchedOffOrderTests.teammateAsync(host, "Alice", work, [spare, third]);
    const chat = await host.createChatAsync();

    await SwitchedOffOrderTests.askAsync(host, chat, alice);
    await host.providers.setEnabledAsync(new ProviderEnabledParams(work.id, false));
    await SwitchedOffOrderTests.askAsync(host, chat, alice);
    await host.providers.setEnabledAsync(new ProviderEnabledParams(work.id, true));
    await SwitchedOffOrderTests.askAsync(host, chat, alice);

    Assert.areEqual("Work fake-large,Spare fake-small,Spare fake-small\nCompleted,Completed,Completed\n"
      + "Work is turned off, Alice goes on with Spare",
      await SwitchedOffOrderTests.shownAsync(host, chat));
  }

  @TestMethod
  @TestData("none")
  @TestData("off")
  @TestData("switched off after use")
  public async triesEachEntryOnceAndSaysWhenEveryOneIsOut(state: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const accounts = await SwitchedOffOrderTests.arrangeAsync(host, state);
    const [work, spare, third] = accounts;
    const alice = await SwitchedOffOrderTests.teammateAsync(host, "Alice", work, [spare, third]);
    const chat = await host.createChatAsync();

    for (const account of accounts)
      host.adapter.limits.set(account.id, new UsageLimit(null));
    await SwitchedOffOrderTests.askAsync(host, chat, alice);

    Assert.areEqual("Work fake-large,Spare fake-small,Third fake-small\nMoved,Moved,Failed\n"
      + "Work is full, Alice goes on with Spare\nSpare is full, Alice goes on with Third\n"
      + "Stopped: Fake provider · Third reached its usage limit. Every Sustain entry is out: Fake provider · Work hasn't said when it resets, "
      + "Fake provider · Spare hasn't said when it resets, Fake provider · Third hasn't said when it resets. "
      + "Once one has room again, send a message, and the work goes on from here. The provider said: Fixture reached its usage limit",
      await SwitchedOffOrderTests.shownAsync(host, chat));
  }

  private static async arrangeAsync(host: CoreHost, state: string): Promise<readonly [Provider, Provider, Provider]> {
    host.adapter.reportLimits();
    const accounts = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare"),
      await host.createProviderAsync("fake", "Third")] as const;
    const [work, spare, third] = accounts;
    const saveAsync = (enabled: boolean): Promise<unknown> =>
      host.engine.saveAccountOrderAsync(new AccountOrder("fake", enabled, [third.id, spare.id, work.id], [spare.id], true));
    if (state === "switched off after use") {
      await saveAsync(true);
      await host.engine.useAccountAsync(new ProviderIdParams(third.id));
    }
    if (state !== "none")
      await saveAsync(false);
    return accounts;
  }

  private static async teammateAsync(host: CoreHost, name: string, own: Provider, entries: readonly Provider[] = [],
    resetsSoonestFirst: boolean = false): Promise<Teammate> {
    const { id } = await host.teammates.createAsync(new TeammateCreateParams(name, null, own.id, Harness.Provider, "fake-large", "low"));
    const fallbacks = entries.map(t => new TeammateFallback(t.id, "fake-small", "low"));
    return host.teammates.updateAsync(TeammateUpdateParams.of(id, { sustain: entries.length > 0, fallbacks, resetsSoonestFirst }));
  }

  private static async askAsync(host: CoreHost, chat: Chat, teammate: Teammate): Promise<void> {
    await host.engine.sendAsync(new MessageSendParams(chat.id, `@${teammate.name} go on`, null, null, [], [teammate.id]));
    await host.engine.waitForIdle();
  }

  private static async shownAsync(host: CoreHost, chat: Chat): Promise<string> {
    const replies = (await host.messages.listAsync(new MessageListParams(chat.id, null))).filter(t => !Object.isNull(t.teammateId));
    const notes = replies.flatMap(t => t.details).filter(t => t.kind === DetailKind.Note || t.kind === DetailKind.Error).map(t => t.text);
    return [host.adapter.requests.map(t => `${t.provider?.label} ${t.requested.model}`).join(), replies.map(t => t.status).join(), ...notes].join("\n");
  }
}
