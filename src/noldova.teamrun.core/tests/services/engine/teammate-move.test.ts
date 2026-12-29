/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources, type UpdatedTeammate } from "@noldova/teamrun.core";
import {
  type Chat, ChatMemberModeParams, ChatMemberParams, ChatMemberSettings, ChatMemberSettingsParams, DetailKind, Harness, type ITeammateChanges,
  MessageListParams, type Provider,
  ProviderEnabledParams, ProviderIdParams, ProviderKind, type Teammate, TeammateCreateParams, TeammateUpdateParams
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";

@TestClass
export class TeammateMoveTests {
  @TestMethod
  public async bringsTheTeammatesModeAlongUnlessTheUpdateNamesOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = TeammateMoveTests.cloudOf(host);
    const [work, spare, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare"),
      await host.createProviderAsync("cloud", "Far")];
    const moved: (string | null)[] = [];

    for (const mode of ["look", "ask", "all", null])
      moved.push((await TeammateMoveTests.moveAsync(host, await TeammateMoveTests.teammateAsync(host, work, mode), { providerId: far.id })).mode);
    const chosen = await TeammateMoveTests.moveAsync(host, await TeammateMoveTests.teammateAsync(host, work, "look"), { providerId: far.id, mode: null });
    const account = await TeammateMoveTests.moveAsync(host, await TeammateMoveTests.teammateAsync(host, work, "all"), { providerId: spare.id });
    const last = await TeammateMoveTests.teammateAsync(host, work, "look");
    host.registry.unregister(cloud.descriptor.id);
    const unknown = await TeammateMoveTests.moveAsync(host, last, { providerId: far.id });

    Assert.areEqual("read,check,free,check", moved.map(t => String(t)).join(","));
    Assert.areEqual("null,all,look", [chosen, account, unknown].map(t => String(t.mode)).join(","));
  }

  @TestMethod
  public async saysInEachChatWhichModeAMoveLoweredAndNothingWhereItAllowsAsMuch(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = TeammateMoveTests.cloudOf(host);
    cloud.modeIds = ["read", "check"];
    const [work, spare, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare"),
      await host.createProviderAsync("cloud", "Far")];
    const alice = await TeammateMoveTests.teammateAsync(host, work, "all");
    const chats = [await TeammateMoveTests.chatAsync(host, alice, null, null), await TeammateMoveTests.chatAsync(host, alice, null, "look")];

    const account = await TeammateMoveTests.updateAsync(host, alice, { providerId: spare.id });
    const same = await TeammateMoveTests.notesAsync(host, chats);
    const moved = await TeammateMoveTests.updateAsync(host, account.teammate, { providerId: far.id });

    const start = `${alice.name}'s permission mode went from all to check, the closest ${cloud.descriptor.displayName} has that allows no more.`;
    Assert.areEqual("all,check", [account, moved].map(t => String(t.teammate.mode)).join(","));
    Assert.areEqual("|", same);
    Assert.areEqual(`${start} You can raise it again under Permissions; a teammate can't.|`, await TeammateMoveTests.notesAsync(host, chats));
    Assert.areEqual("0,1", [account, moved].map(t => t.loweredModes.length).join(","));
    Assert.areEqual(`${start} Only the person can raise it again.`, moved.loweredModes.join());
    Assert.isFalse(Object.hasOwn(account.toJson(), "loweredModes"));
    Assert.areEqual(JSON.stringify(moved.loweredModes), JSON.stringify(moved.toJson()["loweredModes"]));
  }

  @TestMethod
  public async answersWithEachModeOnlyAChatLostOnceAndNamesNoChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = TeammateMoveTests.cloudOf(host);
    host.adapter.modeIds = ["ask", "look", "edits", "all"];
    host.adapter.editsUnaskedModes = ["edits"];
    const [work, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("cloud", "Far")];
    const alice = await TeammateMoveTests.teammateAsync(host, work, "all");
    const chats = [await TeammateMoveTests.chatAsync(host, alice, null, "edits"), await TeammateMoveTests.chatAsync(host, alice, null, "edits"),
      await TeammateMoveTests.chatAsync(host, alice, null, null)];

    const moved = await TeammateMoveTests.updateAsync(host, alice, { providerId: far.id });

    const text = `${alice.name}'s permission mode went from edits to check, the closest ${cloud.descriptor.displayName} has that allows no more.`;
    const line = `${text} You can raise it again under Permissions; a teammate can't.`;
    Assert.areEqual("free", moved.teammate.mode);
    Assert.areEqual(`In at least one chat, ${text} Only the person can raise it again.`, moved.loweredModes.join("|"));
    Assert.areEqual(`${line}|${line}|`, await TeammateMoveTests.notesAsync(host, chats));
  }

  @TestMethod
  public async saysWhichModeAChatOnItsOwnAccountLosesAsTheTeammateMovesThereOrAway(): Promise<void> {
    await using host = await CoreHost.createAsync();
    TeammateMoveTests.giveModes(host.adapter, "look", "ask", "all");
    host.adapter.modeIds = ["edits", "ask", "look", "all"];
    host.adapter.editsUnaskedModes = ["edits"];
    const [work, spare, third] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare"),
      await host.createProviderAsync("fake", "Third")];
    const [alice, bob] = [await TeammateMoveTests.teammateAsync(host, work, "ask"), await TeammateMoveTests.teammateAsync(host, work, "all")];
    const onto = [await TeammateMoveTests.chatAsync(host, alice, spare, null), await TeammateMoveTests.chatAsync(host, alice, third, null),
      await TeammateMoveTests.chatAsync(host, alice, spare, "edits"), await TeammateMoveTests.chatAsync(host, alice, null, null)];
    const away = await TeammateMoveTests.chatAsync(host, bob, spare, null);

    const lowered = await TeammateMoveTests.updateAsync(host, alice, { providerId: spare.id });
    const there = await TeammateMoveTests.updateAsync(host, bob, { providerId: spare.id });
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(away.id, bob.id, null));
    const left = await TeammateMoveTests.updateAsync(host, there.teammate, { providerId: third.id });

    const [first, last] = [`${alice.name}'s permission mode went from edits to ask.`, `${bob.name}'s permission mode went from all to edits.`];
    const [line, answer] = ["You can raise it again under Permissions; a teammate can't.", "Only the person can raise it again."];
    Assert.areEqual(`${first} ${line}|||`, await TeammateMoveTests.notesAsync(host, onto));
    Assert.areEqual(`In at least one chat, ${first} ${answer}`, lowered.loweredModes.join("|"));
    Assert.areEqual(0, there.loweredModes.length);
    Assert.areEqual(`${last} ${line}`, await TeammateMoveTests.notesAsync(host, [away]));
    Assert.areEqual(`In at least one chat, ${last} ${answer}`, left.loweredModes.join("|"));
  }

  @TestMethod
  public async claimsNoClosestModeWhenThePersonChoseTheModeOrTheDefault(): Promise<void> {
    await using host = await CoreHost.createAsync();
    TeammateMoveTests.cloudOf(host);
    const [work, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("cloud", "Far")];
    const texts: string[] = [];

    for (const mode of ["read", null]) {
      const teammate = await TeammateMoveTests.teammateAsync(host, work, "all");
      const chat = await TeammateMoveTests.chatAsync(host, teammate, null, null);
      const moved = await TeammateMoveTests.updateAsync(host, teammate, { providerId: far.id, mode });
      const name = `${teammate.name}'s permission mode `;
      texts.push(...moved.loweredModes.map(t => t.replace(name, "")), (await TeammateMoveTests.notesAsync(host, [chat])).replace(name, ""));
    }

    const [line, answer] = ["You can raise it again under Permissions; a teammate can't.", "Only the person can raise it again."];
    Assert.areEqual(["went from all to read.", "went from all to check."].flatMap(t => [`${t} ${answer}`, `${t} ${line}`]).join("|"), texts.join("|"));
  }

  @TestMethod
  public async answersWithItsOwnChangeWhenAnotherFollowsAtOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = TeammateMoveTests.cloudOf(host);
    const [work, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("cloud", "Far")];
    const alice = await TeammateMoveTests.teammateAsync(host, work, "ask");
    cloud.modeIds = ["read"];

    const first = TeammateMoveTests.updateAsync(host, alice, { providerId: far.id });
    const second = host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { mode: "free" }, far.id));
    const later = await second;
    const held = await first;

    Assert.areEqual("read,free", [held.teammate.mode, later.mode].map(t => String(t)).join(","));
    Assert.isTrue(held.loweredModes.join().startsWith(`${alice.name}'s permission mode went from ask to read,`));
  }

  @TestMethod
  public async keepsOrTranslatesAModeOfAKindWhoseModesAreNotReadYet(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = TeammateMoveTests.cloudOf(host);
    host.adapter.descriptor = ProviderKind.fromJson({ ...host.adapter.descriptor.toJson(), learnsModes: true });
    const [work, spare, third] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare"),
      await host.createProviderAsync("fake", "Third")];
    const far = await host.createProviderAsync("cloud", "Far");
    const [alice, bob] = [await TeammateMoveTests.teammateAsync(host, work, "all"), await TeammateMoveTests.teammateAsync(host, work, null)];
    const pinned = await TeammateMoveTests.chatAsync(host, alice, spare, null);
    const chats = [await TeammateMoveTests.chatAsync(host, alice, null, "ask"), pinned];
    const there = await TeammateMoveTests.moveAsync(host, alice, { providerId: spare.id });
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(pinned.id, alice.id, null));
    host.adapter.modeIds = [];

    const account = await TeammateMoveTests.updateAsync(host, there, { providerId: third.id });
    const kept = await TeammateMoveTests.modesAsync(host, chats, alice);
    cloud.modeIds = ["free"];
    const refused = await Assert.throwsAsync(() => TeammateMoveTests.updateAsync(host, account.teammate, { providerId: far.id, mode: null }), ServiceException);
    const left = await TeammateMoveTests.modesAsync(host, chats, alice);
    cloud.modeIds = ["free", "check", "read"];
    const moved = await TeammateMoveTests.updateAsync(host, account.teammate, { providerId: far.id });
    const unnamed = await TeammateMoveTests.updateAsync(host, bob, { providerId: far.id });

    const closest = `, the closest ${cloud.descriptor.displayName} has that allows no more. Only the person can raise it again.`;
    Assert.areEqual("all,ask,all", [String(account.teammate.mode), kept].join(","));
    Assert.areEqual(0, account.loweredModes.length);
    Assert.isTrue(refused.info.message.startsWith(`${cloud.descriptor.displayName} has no mode that allows as little as ${alice.name}'s mode in the chat`));
    Assert.areEqual("ask,all", left);
    Assert.areEqual("read,read,all", [String(moved.teammate.mode), await TeammateMoveTests.modesAsync(host, chats, alice)].join(","));
    Assert.areEqual([`${alice.name}'s permission mode went from all`, `In at least one chat, ${alice.name}'s permission mode went from ask`]
      .map(t => `${t} to read${closest}`).join("|"), moved.loweredModes.join("|"));
    Assert.areEqual(`${bob.name}'s permission mode went from its provider's default to read${closest}`, unnamed.loweredModes.join("|"));
  }

  @TestMethod
  public async saysNothingOfAModeOfAKindThatIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = TeammateMoveTests.cloudOf(host);
    const [work, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("cloud", "Far")];
    const alice = await TeammateMoveTests.teammateAsync(host, work, "all");
    const chat = await TeammateMoveTests.chatAsync(host, alice, null, null);
    host.registry.unregister(cloud.descriptor.id);

    const away = await TeammateMoveTests.updateAsync(host, alice, { providerId: far.id });
    const back = await TeammateMoveTests.updateAsync(host, away.teammate, { providerId: work.id, mode: "look" });

    Assert.areEqual(0, away.loweredModes.length + back.loweredModes.length);
    Assert.areEqual(String.empty, await TeammateMoveTests.notesAsync(host, [chat]));
  }

  @TestMethod
  public async refusesAProviderWithoutAModeAsStrictAsTheTeammatesOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = TeammateMoveTests.cloudOf(host);
    cloud.modeIds = ["edits"];
    cloud.editsUnaskedModes = ["edits"];
    const [work, gone, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Gone"),
      await host.createProviderAsync("cloud", "Far")];
    const [strict, free, homeless, bound] = [await TeammateMoveTests.teammateAsync(host, work, "look"),
      await TeammateMoveTests.teammateAsync(host, work, "all"), await TeammateMoveTests.teammateAsync(host, gone, null),
      await TeammateMoveTests.teammateAsync(host, gone, "all")];
    await TeammateMoveTests.chatAsync(host, homeless, null, null);
    await host.providers.deleteAsync(new ProviderIdParams(gone.id));

    const refused = await Assert.throwsAsync(() => TeammateMoveTests.moveAsync(host, strict, { providerId: far.id }), ServiceException);
    const unknown = await Assert.throwsAsync(() => TeammateMoveTests.moveAsync(host, bound, { providerId: far.id }), ServiceException);
    const [narrowed, nothing] = [await TeammateMoveTests.moveAsync(host, free, { providerId: far.id }),
      await TeammateMoveTests.moveAsync(host, homeless, { providerId: far.id })];

    const text = cloud.descriptor.displayName;
    Assert.areEqual(Resources.formatTeammateModeNotKept(strict.name, text), refused.info.message);
    Assert.areEqual(Resources.formatTeammateModeNotKept(bound.name, text), unknown.info.message);
    Assert.areEqual(JSON.stringify(strict.toJson()), JSON.stringify((await host.teammates.findAsync(strict.id))?.toJson()));
    Assert.areEqual("edits,null", [narrowed, nothing].map(t => String(t.mode)).join(","));
  }

  @TestMethod
  public async letsNoChatDoMoreThanBeforeUnlessItFollowsTheTeammate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    TeammateMoveTests.cloudOf(host);
    const [work, spare, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare"),
      await host.createProviderAsync("cloud", "Far")];
    const alice = await TeammateMoveTests.teammateAsync(host, work, "all");
    const there = await TeammateMoveTests.chatAsync(host, alice, far, null);
    const chats = [await TeammateMoveTests.chatAsync(host, alice, null, null), await TeammateMoveTests.chatAsync(host, alice, null, "look"),
      await TeammateMoveTests.chatAsync(host, alice, null, "all"), there,
      await TeammateMoveTests.chatAsync(host, alice, far, "read"), await TeammateMoveTests.chatAsync(host, alice, spare, null)];

    const away = await TeammateMoveTests.moveAsync(host, alice, { providerId: far.id });
    const afterwards = await TeammateMoveTests.modesAsync(host, chats, alice);
    const strict = await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { mode: "read" }, far.id));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(there.id, alice.id, null));
    const back = await TeammateMoveTests.moveAsync(host, strict, { providerId: work.id, mode: "all" });

    Assert.areEqual("free,all", [away, back].map(t => String(t.mode)).join(","));
    Assert.areEqual("null,read,free,check,read,null", afterwards);
    Assert.areEqual("null,look,all,read,read,null", await TeammateMoveTests.modesAsync(host, chats, alice));
  }

  @TestMethod
  public async keepsAChatsModeOnAnotherAccountOfTheSameKind(): Promise<void> {
    await using host = await CoreHost.createAsync();
    TeammateMoveTests.giveModes(host.adapter, "look", "ask", "all");
    const [work, spare] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("fake", "Spare")];
    const alice = await TeammateMoveTests.teammateAsync(host, work, "all");
    const chats = [await TeammateMoveTests.chatAsync(host, alice, null, "look"), await TeammateMoveTests.chatAsync(host, alice, spare, null)];

    await TeammateMoveTests.moveAsync(host, alice, { providerId: spare.id });

    Assert.areEqual("look,ask", await TeammateMoveTests.modesAsync(host, chats, alice));
  }

  @TestMethod
  public async namesTheChatWhoseModeTheNewProviderCantKeepAndChangesNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = TeammateMoveTests.cloudOf(host);
    cloud.modeIds = ["edits"];
    cloud.editsUnaskedModes = ["edits"];
    const [work, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("cloud", "Far")];
    const alice = await TeammateMoveTests.teammateAsync(host, work, "all");
    const chat = await TeammateMoveTests.chatAsync(host, alice, null, "look");
    const move = (): Promise<Teammate> => TeammateMoveTests.moveAsync(host, alice, { providerId: far.id, mode: null });

    const refused = await Assert.throwsAsync(move, ServiceException);
    await host.providers.setEnabledAsync(new ProviderEnabledParams(work.id, false));
    const off = await Assert.throwsAsync(move, ServiceException);

    Assert.areEqual(`${cloud.descriptor.displayName} has no mode that allows as little as ${alice.name}'s mode in the chat "${chat.title}". `
      + "Choose a mode that allows more under Permissions in that chat first.", refused.info.message);
    Assert.isTrue(off.info.message.endsWith(" Turn Work on again and choose a mode that allows more under Permissions in that chat first."));
    Assert.areEqual(JSON.stringify(alice.toJson()), JSON.stringify((await host.teammates.findAsync(alice.id))?.toJson()));
    Assert.areEqual("look", await TeammateMoveTests.modesAsync(host, [chat], alice));
  }

  @TestMethod
  public async keepsTheTeammatesPlanModeAsTheChatsOwnWhenNoOtherModeOfTheNewProviderIsAsStrict(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = TeammateMoveTests.cloudOf(host);
    cloud.planMode = "read";
    const [work, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("cloud", "Far")];
    const alice = await TeammateMoveTests.teammateAsync(host, work, "ask");
    const chats = [await TeammateMoveTests.chatAsync(host, alice, null, "look"), await TeammateMoveTests.chatAsync(host, alice, null, null)];

    await TeammateMoveTests.moveAsync(host, alice, { providerId: far.id, mode: "read" });
    const before = await TeammateMoveTests.modesAsync(host, chats, alice);
    await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { mode: "check" }, far.id));

    Assert.areEqual("read,null", before);
    Assert.areEqual("read,null", await TeammateMoveTests.modesAsync(host, chats, alice));
  }

  @TestMethod
  public async keepsAModeChosenInTheChatAsItsOwnWhenTheTeammatesNewModeAllowsAsMuch(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = TeammateMoveTests.cloudOf(host);
    cloud.modeIds = ["read", "free"];
    const [work, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("cloud", "Far")];
    const alice = await TeammateMoveTests.teammateAsync(host, work, "ask");
    const chats = [await TeammateMoveTests.chatAsync(host, alice, null, "look"), await TeammateMoveTests.chatAsync(host, alice, null, null)];

    const moved = await TeammateMoveTests.moveAsync(host, alice, { providerId: far.id });
    await host.teammates.updateAsync(TeammateUpdateParams.of(alice.id, { mode: "free" }, far.id));

    Assert.areEqual("read", moved.mode);
    Assert.areEqual("read,null", await TeammateMoveTests.modesAsync(host, chats, alice));
  }

  @TestMethod
  @TestData("build")
  @TestData("")
  public async countsAModeTheNewProviderSaysNothingAboutAsAllowingEverything(modes: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = TeammateMoveTests.cloudOf(host);
    cloud.modeIds = modes.split(",").filter(t => t !== "");
    const [work, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("cloud", "Far")];
    const [alice, bob] = [await TeammateMoveTests.teammateAsync(host, work, "all"), await TeammateMoveTests.teammateAsync(host, work, "all")];
    const strict = await TeammateMoveTests.chatAsync(host, alice, null, "ask");
    const free = await TeammateMoveTests.chatAsync(host, bob, null, "all");

    const refused = await Assert.throwsAsync(() => TeammateMoveTests.moveAsync(host, alice, { providerId: far.id, mode: null }), ServiceException);
    await TeammateMoveTests.moveAsync(host, bob, { providerId: far.id, mode: null });

    Assert.areEqual(Resources.formatChatModeNotKept(alice.name, cloud.descriptor.displayName, strict.title, work), refused.info.message);
    Assert.areEqual("ask", await TeammateMoveTests.modesAsync(host, [strict], alice));
    Assert.areEqual(modes === "" ? "null" : modes, await TeammateMoveTests.modesAsync(host, [free], bob));
  }

  @TestMethod
  public async keepsAnOutsideChatOnItsProvidersDefaultWhenTheNewDefaultAllowsMore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const cloud = TeammateMoveTests.cloudOf(host);
    cloud.modeIds = ["edits", "check", "read"];
    cloud.editsUnaskedModes = ["edits"];
    const [work, far] = [await host.createProviderAsync("fake", "Work"), await host.createProviderAsync("cloud", "Far")];
    const alice = await TeammateMoveTests.teammateAsync(host, work, "all");
    await host.engine.sendOutsideAsync(alice.id, "Hello", "Codex");
    await host.engine.waitForIdle();
    const outside = await host.chats.listRecentAsync(1);

    await TeammateMoveTests.moveAsync(host, alice, { providerId: far.id, mode: null });

    Assert.areEqual("check", await TeammateMoveTests.modesAsync(host, outside, alice));
  }

  private static giveModes(adapter: FakeProviderAdapter, reads: string, asks: string, all: string): void {
    adapter.modeIds = [asks, reads, all];
    adapter.readOnlyModes = [reads];
    adapter.asksBeforeEditsModes = [asks];
    adapter.unrestrictedModes = [all];
  }

  private static cloudOf(host: CoreHost): FakeProviderAdapter {
    const cloud = new FakeProviderAdapter("cloud");
    host.registry.register(cloud);
    TeammateMoveTests.giveModes(host.adapter, "look", "ask", "all");
    TeammateMoveTests.giveModes(cloud, "read", "check", "free");
    return cloud;
  }

  private static async teammateAsync(host: CoreHost, provider: Provider, mode: string | null): Promise<Teammate> {
    const name = `Alice${(await host.teammates.listAsync()).length}`;
    const created = await host.teammates.createAsync(new TeammateCreateParams(name, null, provider.id, Harness.Provider, null, null));
    return host.teammates.updateAsync(TeammateUpdateParams.of(created.id, { mode }, provider.id));
  }

  private static async moveAsync(host: CoreHost, teammate: Teammate, changes: ITeammateChanges): Promise<Teammate> {
    return (await TeammateMoveTests.updateAsync(host, teammate, changes)).teammate;
  }

  private static updateAsync(host: CoreHost, teammate: Teammate, changes: ITeammateChanges): Promise<UpdatedTeammate> {
    return host.engine.updateTeammateAsync(TeammateUpdateParams.of(teammate.id, changes), teammate);
  }

  private static async chatAsync(host: CoreHost, teammate: Teammate, provider: Provider | null, mode: string | null): Promise<Chat> {
    const chat = await host.createChatAsync();
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, teammate.id));
    if (!Object.isNull(provider))
      await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chat.id, teammate.id, new ChatMemberSettings(null, null, null, provider.id)));
    await host.chats.setMemberModeAsync(new ChatMemberModeParams(chat.id, teammate.id, mode));
    return chat;
  }

  private static async notesAsync(host: CoreHost, chats: readonly Chat[]): Promise<string> {
    const notes: string[] = [];
    for (const chat of chats)
      notes.push((await host.messages.listAsync(new MessageListParams(chat.id, null))).flatMap(t => t.details)
        .filter(t => t.kind === DetailKind.Note && t.text.includes("permission mode")).map(t => t.text).join());
    return notes.join("|");
  }

  private static async modesAsync(host: CoreHost, chats: readonly Chat[], teammate: Teammate): Promise<string> {
    const modes: string[] = [];
    for (const chat of chats)
      modes.push(String((await host.chats.findMemberAsync(new ChatMemberParams(chat.id, teammate.id)))?.mode));
    return modes.join(",");
  }
}
