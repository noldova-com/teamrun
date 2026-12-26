/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader, type JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatsService, Resources, UnflushedTransaction } from "@noldova/teamrun.core";
import { ServiceException } from "@noldova/teamrun.services";
import {
  ChatPlace, ChatPlaceParams, Chat, ChatCreateParams, ChatIdParams, type Department, DepartmentCreateParams, DepartmentIdParams,
  DepartmentMemberSetParams, ErrorCode, EventName, Harness, MessageSendParams, MethodName, OrganizationChat, OrganizationCreateParams, OrganizationIdParams,
  OrganizationParent, OrganizationReportParams, Request, type Response, type Teammate, TeammateCreateParams, TeammateIdParams, TeammatePlaceParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { StatementTrap } from "../../fixtures/statement-trap.fixture.js";

@TestClass
export class OrganizationChatsTests {
  private static readonly mine: string = Resources.defaultOrganizationId;

  @TestMethod
  public async startsAUnitsChatWithItsLeadAndDirectMembersOnlyAndTheLeadAnsweringAndKeepsThePlaceAfterAReopen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const tree = await OrganizationChatsTests.treeAsync(host);
    const before = host.listener.count(EventName.StateInvalidated);

    const chat = await OrganizationChatsTests.createAsync(host, OrganizationParent.department(tree.devs.id));
    const reopened = await new ChatsService(host.context, host.drafts, host.log).findAsync(chat.id);

    Assert.areEqual([tree.copilot.id, tree.grok.id].sort().join(","), await OrganizationChatsTests.membersAsync(host, chat.id));
    Assert.areEqual(tree.copilot.id, chat.responder?.teammateId);
    Assert.areEqual(JSON.stringify(new ChatPlace(OrganizationChatsTests.mine, OrganizationParent.department(tree.devs.id)).toJson()),
      JSON.stringify(reopened?.place?.toJson()));
    Assert.areEqual(tree.copilot.id, reopened?.responder?.teammateId);
    Assert.areEqual(before + 1, host.listener.count(EventName.StateInvalidated));
  }

  @TestMethod
  public async startsAUnitsChatWithItsPeopleWithoutWaitingForTheDisk(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const tree = await OrganizationChatsTests.treeAsync(host);
    const marks: boolean[] = [];
    {
      using _ = new StatementTrap(host.context.database.connection, (t, transaction) => {
        if ([Resources.insertChat, Resources.insertMember, Resources.updateChat].includes(t.text))
          marks.push(!Object.isNull(transaction) && UnflushedTransaction.isMarked(transaction) && UnflushedTransaction.isFollowed(transaction));
        return t;
      });
      await OrganizationChatsTests.createAsync(host, OrganizationParent.department(tree.devs.id));
    }

    Assert.areEqual("true,true,true,true", marks.join());
  }

  @TestMethod
  public async startsALeaderlessUnitsChatWithItsMembersAndNoResponderAndATeammatesChatWithThatTeammateAnswering(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const tree = await OrganizationChatsTests.treeAsync(host);
    const ops = await host.organization.createAsync(new DepartmentCreateParams(OrganizationChatsTests.mine, "OPS", await host.typeAsync(),
      OrganizationParent.person));
    await host.organization.setMemberAsync(new DepartmentMemberSetParams(OrganizationChatsTests.mine, tree.eve.id, ops.id));

    const leaderless = await OrganizationChatsTests.createAsync(host, OrganizationParent.department(ops.id));
    const own = await OrganizationChatsTests.createAsync(host, OrganizationParent.teammate(tree.grok.id));

    Assert.areEqual(tree.eve.id, await OrganizationChatsTests.membersAsync(host, leaderless.id));
    Assert.isNull(leaderless.responder);
    Assert.areEqual(tree.grok.id, await OrganizationChatsTests.membersAsync(host, own.id));
    Assert.areEqual(tree.grok.id, own.responder?.teammateId);
    Assert.areEqual(tree.grok.id, own.place?.parent.id);
  }

  @TestMethod
  public async letsTheNamedTeammateAnswerInAChatUnderAUnitOrWithoutAPlaceAndRefusesAMissingOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const tree = await OrganizationChatsTests.treeAsync(host);
    const place = new ChatPlace(OrganizationChatsTests.mine, OrganizationParent.department(tree.devs.id));

    const placed = await host.engine.createChatAsync(new ChatCreateParams(null, "Plan", tree.eve.id, place));
    const plain = await host.engine.createChatAsync(new ChatCreateParams(null, "Plan", tree.eve.id));

    Assert.areEqual([tree.eve.id, tree.eve.id].join(","), [placed, plain].map(t => t.responder?.teammateId ?? "none").join(","));
    Assert.areEqual([tree.copilot.id, tree.eve.id, tree.grok.id].sort().join(","), await OrganizationChatsTests.membersAsync(host, placed.id));
    Assert.areEqual(tree.eve.id, await OrganizationChatsTests.membersAsync(host, plain.id));
    await Assert.throwsAsync(() => host.engine.createChatAsync(new ChatCreateParams(null, "Plan", "missing")), ServiceException);
  }

  @TestMethod
  public async startsAChatThatNamesNobodyWithTheTeammateUsedLastAndWithNobodyWhileThereIsNoTeammate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const nobody = await host.engine.createChatAsync(new ChatCreateParams(null, "Plan"));
    const tree = await OrganizationChatsTests.treeAsync(host);
    const asked = await host.engine.createChatAsync(new ChatCreateParams(null, "Plan", tree.grok.id));
    await host.engine.sendAsync(new MessageSendParams(asked.id, "Hello", null, null, [], [], tree.grok.id));
    await host.engine.waitForIdle();

    const next = await host.engine.createChatAsync(new ChatCreateParams(null, "Plan"));

    Assert.isNull(nobody.responder);
    Assert.areEqual(tree.grok.id, next.responder?.teammateId);
    Assert.areEqual(tree.grok.id, await OrganizationChatsTests.membersAsync(host, next.id));
  }

  @TestMethod
  public async refusesAPlaceWhoseOrganizationOrUnitIsMissingOrWhoseTeammateIsntPlacedAndMakesNoChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const tree = await OrganizationChatsTests.treeAsync(host);
    const ada = await OrganizationChatsTests.teammateAsync(host, "Ada");
    const chats = (await host.chats.listRecentAsync(100)).length;

    const refused = [
      await OrganizationChatsTests.createInAsync(host, "nowhere", OrganizationParent.department(tree.devs.id)),
      await OrganizationChatsTests.createInAsync(host, OrganizationChatsTests.mine, OrganizationParent.department("gone")),
      await OrganizationChatsTests.createInAsync(host, OrganizationChatsTests.mine, OrganizationParent.teammate(ada.id))
    ];

    Assert.areEqual([ErrorCode.NotFound, ErrorCode.NotFound, ErrorCode.NotFound].join(","), refused.map(t => t.info?.name).join(","));
    Assert.areEqual(chats, (await host.chats.listRecentAsync(100)).length);
  }

  @TestMethod
  public async movesAChatUnderAnotherPlaceAndBackToChatsAndRefusesAMissingPlaceWithoutMovingIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const tree = await OrganizationChatsTests.treeAsync(host);
    const chat = await host.chats.createAsync(new ChatCreateParams(null, "Notes"));

    const placed = Chat.fromJson((await OrganizationChatsTests.dispatchAsync(host, MethodName.ChatPlace,
      new ChatPlaceParams(chat.id, OrganizationChatsTests.placeIn(OrganizationParent.teammate(tree.bo.id))).toJson())).payload);
    const refused = await OrganizationChatsTests.dispatchAsync(host, MethodName.ChatPlace,
      new ChatPlaceParams(chat.id, OrganizationChatsTests.placeIn(OrganizationParent.department("gone"))).toJson());
    const kept = await host.chats.findAsync(chat.id);
    const cleared = Chat.fromJson((await OrganizationChatsTests.dispatchAsync(host, MethodName.ChatPlace,
      new ChatPlaceParams(chat.id, null).toJson())).payload);

    Assert.areEqual(tree.bo.id, placed.place?.parent.id);
    Assert.areEqual(ErrorCode.NotFound, refused.info?.name);
    Assert.areEqual(tree.bo.id, kept?.place?.parent.id);
    Assert.isNull(cleared.place);
    Assert.isNull((await host.chats.findAsync(chat.id))?.place);
  }

  @TestMethod
  public async liftsADeletedUnitsChatsToItsParentAndTakesAnUnplacedTeammatesOrADeletedOrganizationsChatsBackToChats(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const tree = await OrganizationChatsTests.treeAsync(host);
    const qa = await OrganizationChatsTests.createAsync(host, OrganizationParent.department(tree.qa.id));
    const bo = await OrganizationChatsTests.createAsync(host, OrganizationParent.teammate(tree.bo.id));
    const grok = await OrganizationChatsTests.createAsync(host, OrganizationParent.teammate(tree.grok.id));
    const studio = await host.organization.createOrganizationAsync(new OrganizationCreateParams("Studio", null));
    await host.organization.placeAsync(new TeammatePlaceParams(studio.id, tree.eve.id, OrganizationParent.person, 0));
    const elsewhere = await host.engine.createChatAsync(new ChatCreateParams(null, "Plan", null,
      new ChatPlace(studio.id, OrganizationParent.teammate(tree.eve.id))));

    await host.organization.deleteAsync(new DepartmentIdParams(OrganizationChatsTests.mine, tree.qa.id));
    const lifted = [await OrganizationChatsTests.placeOfAsync(host, qa), await OrganizationChatsTests.placeOfAsync(host, bo)];
    await host.organization.placeAsync(new TeammatePlaceParams(OrganizationChatsTests.mine, tree.bo.id, null, 0));
    const unplaced = [await OrganizationChatsTests.placeOfAsync(host, bo), await OrganizationChatsTests.placeOfAsync(host, grok)];
    await host.organization.deleteAsync(new DepartmentIdParams(OrganizationChatsTests.mine, tree.devs.id));
    await host.organization.deleteOrganizationAsync(new OrganizationIdParams(studio.id));

    Assert.areEqual([`${OrganizationChatsTests.mine} Department ${tree.devs.id}`, `${OrganizationChatsTests.mine} Teammate ${tree.bo.id}`].join(","),
      lifted.join(","));
    Assert.areEqual(["chats", `${OrganizationChatsTests.mine} Teammate ${tree.grok.id}`].join(","), unplaced.join(","));
    Assert.areEqual("chats,chats", [await OrganizationChatsTests.placeOfAsync(host, qa), await OrganizationChatsTests.placeOfAsync(host, elsewhere)].join(","));
  }

  @TestMethod
  public async readsATeammatesManagerUnitsDirectReportsAndPlacedChatsInEachOrganization(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const tree = await OrganizationChatsTests.treeAsync(host);
    const placed = await OrganizationChatsTests.createAsync(host, OrganizationParent.teammate(tree.copilot.id));

    const top = await OrganizationChatsTests.placesAsync(host, tree.copilot);
    const grokChat = await host.engine.openReportChatAsync(new OrganizationReportParams(tree.copilot.id, tree.grok.id));
    const after = await OrganizationChatsTests.placesAsync(host, tree.copilot);
    const deep = await OrganizationChatsTests.placesAsync(host, tree.nova);
    const unknown = await OrganizationChatsTests.dispatchAsync(host, MethodName.OrganizationPlaceRead, new TeammateIdParams("gone").toJson());
    const type = await OrganizationChatsTests.typeNameAsync(host);
    const copilot = { teammateId: tree.copilot.id, name: "Copilot" };
    const bo = { teammateId: tree.bo.id, name: "Bo" };

    Assert.areEqual(JSON.stringify([{
      organizationId: OrganizationChatsTests.mine, name: Listed.at(top, 0)["name"], manager: null,
      units: [{ departmentId: tree.devs.id, name: "DEVS", type, leader: copilot, leads: true, under: false },
        { departmentId: tree.qa.id, name: "QA", type, leader: bo, leads: false, under: true }],
      reports: [{ teammateId: tree.bo.id, name: "Bo", chatId: null, through: null }, { teammateId: tree.grok.id, name: "Grok", chatId: null, through: null }],
      chats: [{ chatId: placed.id, title: "Plan" }]
    }]), JSON.stringify(top));
    Assert.areEqual(JSON.stringify([{ teammateId: tree.bo.id, name: "Bo", chatId: null, through: null },
      { teammateId: tree.grok.id, name: "Grok", chatId: grokChat["chatId"], through: null }]),
      JSON.stringify(Listed.at(after, 0)["reports"]));
    Assert.areEqual(JSON.stringify({ teammateId: tree.bo.id, name: "Bo", chatId: null }), JSON.stringify(Listed.at(deep, 0)["manager"]));
    Assert.areEqual(JSON.stringify([{ departmentId: tree.qa.id, name: "QA", type, leader: bo, leads: false, under: false }]),
      JSON.stringify(Listed.at(deep, 0)["units"]));
    Assert.areEqual("[]", JSON.stringify(await OrganizationChatsTests.placesAsync(host, tree.eve)));
    Assert.areEqual(ErrorCode.NotFound, unknown.info?.name);
  }

  @TestMethod
  public async listsALeaderlessUnitUnderALeadAndNamesItAsTheUnitItsMembersReportThrough(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const lead = await OrganizationChatsTests.teammateAsync(host, "Lead");
    const dev = await OrganizationChatsTests.teammateAsync(host, "Dev");
    const solo = await OrganizationChatsTests.teammateAsync(host, "Solo");
    await host.organization.placeAsync(new TeammatePlaceParams(OrganizationChatsTests.mine, lead.id, OrganizationParent.person, 0));
    await host.organization.placeAsync(new TeammatePlaceParams(OrganizationChatsTests.mine, solo.id, OrganizationParent.teammate(lead.id), 0));
    const devs = await host.organization.createAsync(new DepartmentCreateParams(OrganizationChatsTests.mine, "DEVS", await host.typeAsync(),
      OrganizationParent.teammate(lead.id), null));
    await host.organization.setMemberAsync(new DepartmentMemberSetParams(OrganizationChatsTests.mine, dev.id, devs.id));

    const leads = await OrganizationChatsTests.placeAsync(host, lead);
    const member = await OrganizationChatsTests.placeAsync(host, dev);
    const type = await OrganizationChatsTests.typeNameAsync(host);

    Assert.areEqual(JSON.stringify([{ departmentId: devs.id, name: "DEVS", type, leader: null, leads: false, under: true }]), JSON.stringify(leads["units"]));
    Assert.areEqual(JSON.stringify([{ teammateId: dev.id, name: "Dev", chatId: null, through: { departmentId: devs.id, name: "DEVS" } },
      { teammateId: solo.id, name: "Solo", chatId: null, through: null }]), JSON.stringify(leads["reports"]));
    Assert.areEqual(JSON.stringify({ teammateId: lead.id, name: "Lead", chatId: null }), JSON.stringify(member["manager"]));
    Assert.areEqual(JSON.stringify([{ departmentId: devs.id, name: "DEVS", type, leader: null, leads: false, under: false }]), JSON.stringify(member["units"]));
  }

  @TestMethod
  public async opensADirectReportsChatOnceAndRefusesADeeperTeammateNamingTheReportToGoThroughAndAnyoneElse(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const tree = await OrganizationChatsTests.treeAsync(host);

    const made = OrganizationChatsTests.objectOf(await OrganizationChatsTests.openReportAsync(host, tree.copilot, tree.grok, null));
    const again = OrganizationChatsTests.objectOf(await OrganizationChatsTests.openReportAsync(host, tree.copilot, tree.grok, OrganizationChatsTests.mine));
    const deeper = await OrganizationChatsTests.openReportAsync(host, tree.copilot, tree.nova, null);
    const upward = await OrganizationChatsTests.openReportAsync(host, tree.grok, tree.copilot, null);
    const outside = await OrganizationChatsTests.openReportAsync(host, tree.copilot, tree.grok, "nowhere");
    const opened = await host.chats.findAsync(String(made["chatId"]));

    Assert.areEqual(JSON.stringify({ organizationId: OrganizationChatsTests.mine, chatId: made["chatId"], made: true }), JSON.stringify(made));
    Assert.areEqual(JSON.stringify({ organizationId: OrganizationChatsTests.mine, chatId: made["chatId"], made: false }), JSON.stringify(again));
    Assert.areEqual(tree.grok.id, opened?.organizationChat?.teammateId);
    Assert.areEqual([ErrorCode.InvalidParams, ErrorCode.InvalidParams, ErrorCode.InvalidParams].join(","),
      [deeper, upward, outside].map(t => t.info?.name).join(","));
    Assert.areEqual([Resources.formatReportThrough("Nova", "Bo"), Resources.formatNotYourReport("Copilot"), Resources.formatNotYourReport("Grok")].join(","),
      [deeper, upward, outside].map(t => t.info?.message).join(","));
  }

  @TestMethod
  public async letsAUnitWithNoLeaderReportToThePersonAndTheLeaderOfAUnitInsideItManageItsOwnMembers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const eve = await OrganizationChatsTests.teammateAsync(host, "Eve");
    const bo = await OrganizationChatsTests.teammateAsync(host, "Bo");
    const nova = await OrganizationChatsTests.teammateAsync(host, "Nova");
    const type = await host.typeAsync();
    const studio = await host.organization.createAsync(new DepartmentCreateParams(OrganizationChatsTests.mine, "Studio", type, OrganizationParent.person,
      null));
    await host.organization.setMemberAsync(new DepartmentMemberSetParams(OrganizationChatsTests.mine, eve.id, studio.id));
    const lab = await host.organization.createAsync(new DepartmentCreateParams(OrganizationChatsTests.mine, "Lab", type,
      OrganizationParent.department(studio.id), bo.id));
    await host.organization.setMemberAsync(new DepartmentMemberSetParams(OrganizationChatsTests.mine, nova.id, lab.id));

    const places = [await OrganizationChatsTests.placeAsync(host, eve), await OrganizationChatsTests.placeAsync(host, bo),
      await OrganizationChatsTests.placeAsync(host, nova)];
    const fromLeader = await OrganizationChatsTests.openReportAsync(host, bo, nova, null);
    const fromPeer = await OrganizationChatsTests.openReportAsync(host, eve, nova, null);

    Assert.areEqual(JSON.stringify([null, null, { teammateId: bo.id, name: "Bo", chatId: null }]), JSON.stringify(places.map(t => t["manager"])));
    Assert.areEqual(JSON.stringify([[], [{ teammateId: nova.id, name: "Nova", chatId: null, through: null }], []]),
      JSON.stringify(places.map(t => t["reports"])));
    Assert.isFalse(fromLeader.hasErrors, fromLeader.info?.message);
    Assert.areEqual(Resources.formatNotYourReport("Nova"), fromPeer.info?.message);
  }

  @TestMethod
  public async opensANewChatInAnOrganizationMadeAfterTheTeammatesEarlierOrganizationWasDeleted(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const copilot = await OrganizationChatsTests.teammateAsync(host, "Copilot");
    const grok = await OrganizationChatsTests.teammateAsync(host, "Grok");
    const devs = await host.organization.createAsync(new DepartmentCreateParams(Resources.defaultOrganizationId, "DEVS", await host.typeAsync(),
      OrganizationParent.person, copilot.id));
    await host.organization.setMemberAsync(new DepartmentMemberSetParams(Resources.defaultOrganizationId, grok.id, devs.id));
    const before = await OrganizationChatsTests.sendAsync(host, new OrganizationChat(Resources.defaultOrganizationId, grok.id), "Status?");
    const noldova = await host.organization.createOrganizationAsync(new OrganizationCreateParams("Noldova", null));
    await host.organization.deleteOrganizationAsync(new OrganizationIdParams(Resources.defaultOrganizationId));
    await host.organization.placeAsync(new TeammatePlaceParams(noldova.id, grok.id, OrganizationParent.person, 0));

    const after = await OrganizationChatsTests.sendAsync(host, new OrganizationChat(noldova.id, grok.id), "Status?");
    const left = await host.chats.findAsync(before);
    const opened = await host.chats.findAsync(after);
    const [first, asked] = host.adapter.requests;
    Assert.isNotNull(left);
    Assert.isNotNull(opened);
    Assert.isDefined(first);
    Assert.isDefined(asked);
    const sent = [asked.prompt, asked.instructions, asked.freshPrompt, asked.instructionsWithoutTools].join(" ");

    Assert.areNotEqual(before, after);
    Assert.isNull(left.organizationChat);
    Assert.areEqual(noldova.id, opened.organizationChat?.organizationId);
    Assert.isTrue(asked.prompt.includes(Resources.formatOrganizationRole(Resources.organizationNoDepartment, Resources.organizationReportsToPerson, [])));
    Assert.isTrue(first.prompt.includes("DEVS"));
    Assert.isFalse(sent.includes("DEVS") || sent.includes("Copilot"));
    Assert.isNull(asked.resumeNativeSessionId);
  }

  @TestMethod
  public async keepsATeammatesOwnChatInEachOfTwoOrganizations(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const grok = await OrganizationChatsTests.teammateAsync(host, "Grok");
    const studio = await host.organization.createOrganizationAsync(new OrganizationCreateParams("Studio", null));
    await host.organization.placeAsync(new TeammatePlaceParams(Resources.defaultOrganizationId, grok.id, OrganizationParent.person, 0));
    await host.organization.placeAsync(new TeammatePlaceParams(studio.id, grok.id, OrganizationParent.person, 0));

    const mine = await host.engine.openOrganizationChatAsync(new OrganizationChat(Resources.defaultOrganizationId, grok.id));
    const studios = await host.engine.openOrganizationChatAsync(new OrganizationChat(studio.id, grok.id));
    const reopened = [await host.engine.openOrganizationChatAsync(new OrganizationChat(Resources.defaultOrganizationId, grok.id)),
      await host.engine.openOrganizationChatAsync(new OrganizationChat(studio.id, grok.id))];

    Assert.areNotEqual(mine.id, studios.id);
    Assert.areEqual(`${mine.id},${studios.id}`, reopened.map(t => t.id).join(","));
    Assert.areEqual(`${Resources.defaultOrganizationId},${studio.id}`, [mine, studios].map(t => t.organizationChat?.organizationId).join(","));
  }

  private static async treeAsync(host: CoreHost): Promise<PlaceTree> {
    const copilot = await OrganizationChatsTests.teammateAsync(host, "Copilot");
    const grok = await OrganizationChatsTests.teammateAsync(host, "Grok");
    const bo = await OrganizationChatsTests.teammateAsync(host, "Bo");
    const nova = await OrganizationChatsTests.teammateAsync(host, "Nova");
    const eve = await OrganizationChatsTests.teammateAsync(host, "Eve");
    const type = await host.typeAsync();
    const devs = await host.organization.createAsync(new DepartmentCreateParams(OrganizationChatsTests.mine, "DEVS", type, OrganizationParent.person,
      copilot.id));
    await host.organization.setMemberAsync(new DepartmentMemberSetParams(OrganizationChatsTests.mine, grok.id, devs.id));
    const qa = await host.organization.createAsync(new DepartmentCreateParams(OrganizationChatsTests.mine, "QA", type, OrganizationParent.department(devs.id),
      bo.id));
    await host.organization.setMemberAsync(new DepartmentMemberSetParams(OrganizationChatsTests.mine, nova.id, qa.id));
    return new PlaceTree(copilot, grok, bo, nova, eve, devs, qa);
  }

  private static async teammateAsync(host: CoreHost, name: string): Promise<Teammate> {
    return await host.teammates.createAsync(new TeammateCreateParams(name, null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
  }

  private static async sendAsync(host: CoreHost, chat: OrganizationChat, text: string): Promise<string> {
    const opened = await host.engine.openOrganizationChatAsync(chat);
    await host.engine.sendAsync(new MessageSendParams(opened.id, text, null, null, [], [], chat.teammateId));
    await host.engine.waitForIdle();
    return opened.id;
  }

  private static async createAsync(host: CoreHost, parent: OrganizationParent): Promise<Chat> {
    const response = await OrganizationChatsTests.dispatchAsync(host, MethodName.ChatCreate,
      new ChatCreateParams(null, "Plan", null, new ChatPlace(OrganizationChatsTests.mine, parent)).toJson());
    Assert.isFalse(response.hasErrors, response.info?.message);
    return Chat.fromJson(response.payload);
  }

  private static async createInAsync(host: CoreHost, organizationId: string, parent: OrganizationParent): Promise<Response> {
    return await OrganizationChatsTests.dispatchAsync(host, MethodName.ChatCreate,
      new ChatCreateParams(null, "Plan", null, new ChatPlace(organizationId, parent)).toJson());
  }

  private static placeIn(parent: OrganizationParent): ChatPlace {
    return new ChatPlace(OrganizationChatsTests.mine, parent);
  }

  private static async placeOfAsync(host: CoreHost, chat: Chat): Promise<string> {
    const found = await host.chats.findAsync(chat.id);
    Assert.isNotNull(found);
    return Object.isNull(found.place) ? "chats" : `${found.place.organizationId} ${found.place.parent.kind} ${found.place.parent.id}`;
  }

  private static async placesAsync(host: CoreHost, teammate: Teammate): Promise<JsonObject[]> {
    const response = await OrganizationChatsTests.dispatchAsync(host, MethodName.OrganizationPlaceRead, new TeammateIdParams(teammate.id).toJson());
    return JsonReader.fromValue({ items: response.payload }).readObjectArray("items").map(t => t.toJson());
  }

  private static async typeNameAsync(host: CoreHost): Promise<string> {
    const organization = await host.organization.findAsync(OrganizationChatsTests.mine);
    Assert.isNotNull(organization);
    return Listed.at(organization.nodeTypes, 0).name;
  }

  private static async placeAsync(host: CoreHost, teammate: Teammate): Promise<JsonObject> {
    return Listed.at(await OrganizationChatsTests.placesAsync(host, teammate), 0);
  }

  private static async openReportAsync(host: CoreHost, teammate: Teammate, report: Teammate, organizationId: string | null): Promise<Response> {
    return await OrganizationChatsTests.dispatchAsync(host, MethodName.OrganizationReportChatOpen,
      new OrganizationReportParams(teammate.id, report.id, organizationId).toJson());
  }

  private static objectOf(response: Response): JsonObject {
    return JsonReader.fromValue(response.payload).toJson();
  }

  private static async membersAsync(host: CoreHost, chatId: string): Promise<string> {
    return (await host.chats.listMembersAsync(new ChatIdParams(chatId))).map(t => t.teammateId).sort().join(",");
  }

  private static async dispatchAsync(host: CoreHost, method: MethodName, payload: unknown): Promise<Response> {
    return await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
  }
}

class PlaceTree {
  public readonly copilot: Teammate;
  public readonly grok: Teammate;
  public readonly bo: Teammate;
  public readonly nova: Teammate;
  public readonly eve: Teammate;
  public readonly devs: Department;
  public readonly qa: Department;

  public constructor(copilot: Teammate, grok: Teammate, bo: Teammate, nova: Teammate, eve: Teammate, devs: Department, qa: Department) {
    this.copilot = copilot;
    this.grok = grok;
    this.bo = bo;
    this.nova = nova;
    this.eve = eve;
    this.devs = devs;
    this.qa = qa;
  }
}
