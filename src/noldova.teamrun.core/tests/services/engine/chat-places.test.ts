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
import { ConversationsService, Resources } from "@noldova/teamrun.core";
import {
  ChatPlace, ChatPlaceParams, Conversation, ConversationCreateParams, ConversationIdParams, type Department, DepartmentCreateParams, DepartmentIdParams,
  DepartmentMemberSetParams, ErrorCode, EventName, Harness, MethodName, OrganizationCreateParams, OrganizationIdParams, OrganizationParent,
  OrganizationReportParams, Request, type Response, type Teammate, TeammateCreateParams, TeammateIdParams, TeammatePlaceParams
} from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class ChatPlacesTests {
  private static readonly mine: string = Resources.defaultOrganizationId;

  @TestMethod
  public async startsAUnitsChatWithItsLeadAndDirectMembersOnlyAndTheLeadAnsweringAndKeepsThePlaceAfterAReopen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const tree = await ChatPlacesTests.treeAsync(host);
    const before = host.listener.count(EventName.StateInvalidated);

    const chat = await ChatPlacesTests.createAsync(host, OrganizationParent.department(tree.devs.id));
    const reopened = await new ConversationsService(host.context, host.drafts, host.log).findAsync(chat.id);

    Assert.areEqual([tree.copilot.id, tree.grok.id].sort().join(","), await ChatPlacesTests.membersAsync(host, chat.id));
    Assert.areEqual(tree.copilot.id, chat.responder?.teammateId);
    Assert.areEqual(JSON.stringify(new ChatPlace(ChatPlacesTests.mine, OrganizationParent.department(tree.devs.id)).toJson()),
      JSON.stringify(reopened?.place?.toJson()));
    Assert.areEqual(tree.copilot.id, reopened?.responder?.teammateId);
    Assert.areEqual(before + 1, host.listener.count(EventName.StateInvalidated));
  }

  @TestMethod
  public async startsALeaderlessUnitsChatWithItsMembersAndNoResponderAndATeammatesChatWithThatTeammateAnswering(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const tree = await ChatPlacesTests.treeAsync(host);
    const ops = await host.organization.createAsync(new DepartmentCreateParams(ChatPlacesTests.mine, "OPS", await host.typeAsync(), OrganizationParent.person));
    await host.organization.setMemberAsync(new DepartmentMemberSetParams(ChatPlacesTests.mine, tree.eve.id, ops.id));

    const leaderless = await ChatPlacesTests.createAsync(host, OrganizationParent.department(ops.id));
    const own = await ChatPlacesTests.createAsync(host, OrganizationParent.teammate(tree.grok.id));

    Assert.areEqual(tree.eve.id, await ChatPlacesTests.membersAsync(host, leaderless.id));
    Assert.isNull(leaderless.responder);
    Assert.areEqual(tree.grok.id, await ChatPlacesTests.membersAsync(host, own.id));
    Assert.areEqual(tree.grok.id, own.responder?.teammateId);
    Assert.areEqual(tree.grok.id, own.place?.parent.id);
  }

  @TestMethod
  public async refusesAPlaceWhoseOrganizationOrUnitIsMissingOrWhoseTeammateIsntPlacedAndMakesNoChat(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const tree = await ChatPlacesTests.treeAsync(host);
    const ada = await ChatPlacesTests.teammateAsync(host, "Ada");
    const chats = (await host.conversations.listRecentAsync(100)).length;
    const create = (organizationId: string, parent: OrganizationParent): Promise<Response> => ChatPlacesTests.dispatchAsync(host, MethodName.ConversationCreate,
      new ConversationCreateParams(null, "Plan", null, new ChatPlace(organizationId, parent)).toJson());

    const refused = [
      await create("nowhere", OrganizationParent.department(tree.devs.id)),
      await create(ChatPlacesTests.mine, OrganizationParent.department("gone")),
      await create(ChatPlacesTests.mine, OrganizationParent.teammate(ada.id))
    ];

    Assert.areEqual([ErrorCode.NotFound, ErrorCode.NotFound, ErrorCode.NotFound].join(","), refused.map(t => t.info?.name).join(","));
    Assert.areEqual(chats, (await host.conversations.listRecentAsync(100)).length);
  }

  @TestMethod
  public async movesAChatUnderAnotherPlaceAndBackToChatsAndRefusesAMissingPlaceWithoutMovingIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const tree = await ChatPlacesTests.treeAsync(host);
    const chat = await host.conversations.createAsync(new ConversationCreateParams(null, "Notes"));
    const place = (parent: OrganizationParent): ChatPlace => new ChatPlace(ChatPlacesTests.mine, parent);

    const placed = Conversation.fromJson((await ChatPlacesTests.dispatchAsync(host, MethodName.ConversationPlace,
      new ChatPlaceParams(chat.id, place(OrganizationParent.teammate(tree.bo.id))).toJson())).payload);
    const refused = await ChatPlacesTests.dispatchAsync(host, MethodName.ConversationPlace,
      new ChatPlaceParams(chat.id, place(OrganizationParent.department("gone"))).toJson());
    const kept = await host.conversations.findAsync(chat.id);
    const cleared = Conversation.fromJson((await ChatPlacesTests.dispatchAsync(host, MethodName.ConversationPlace, new ChatPlaceParams(chat.id, null).toJson())).payload);

    Assert.areEqual(tree.bo.id, placed.place?.parent.id);
    Assert.areEqual(ErrorCode.NotFound, refused.info?.name);
    Assert.areEqual(tree.bo.id, kept?.place?.parent.id);
    Assert.isNull(cleared.place);
    Assert.isNull((await host.conversations.findAsync(chat.id))?.place);
  }

  @TestMethod
  public async liftsADeletedUnitsChatsToItsParentAndTakesAnUnplacedTeammatesOrADeletedOrganizationsChatsBackToChats(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const tree = await ChatPlacesTests.treeAsync(host);
    const qa = await ChatPlacesTests.createAsync(host, OrganizationParent.department(tree.qa.id));
    const bo = await ChatPlacesTests.createAsync(host, OrganizationParent.teammate(tree.bo.id));
    const grok = await ChatPlacesTests.createAsync(host, OrganizationParent.teammate(tree.grok.id));
    const studio = await host.organization.createOrganizationAsync(new OrganizationCreateParams("Studio", null));
    await host.organization.placeAsync(new TeammatePlaceParams(studio.id, tree.eve.id, OrganizationParent.person, 0));
    const elsewhere = await host.engine.createChatAsync(new ConversationCreateParams(null, "Plan", null,
      new ChatPlace(studio.id, OrganizationParent.teammate(tree.eve.id))));
    const placeOf = async (chat: Conversation): Promise<string> => {
      const found = await host.conversations.findAsync(chat.id);
      return Object.isNull(found?.place ?? null) ? "chats" : `${found?.place?.organizationId} ${found?.place?.parent.kind} ${found?.place?.parent.id}`;
    };

    await host.organization.deleteAsync(new DepartmentIdParams(ChatPlacesTests.mine, tree.qa.id));
    const lifted = [await placeOf(qa), await placeOf(bo)];
    await host.organization.placeAsync(new TeammatePlaceParams(ChatPlacesTests.mine, tree.bo.id, null, 0));
    const unplaced = [await placeOf(bo), await placeOf(grok)];
    await host.organization.deleteAsync(new DepartmentIdParams(ChatPlacesTests.mine, tree.devs.id));
    await host.organization.deleteOrganizationAsync(new OrganizationIdParams(studio.id));

    Assert.areEqual([`${ChatPlacesTests.mine} Department ${tree.devs.id}`, `${ChatPlacesTests.mine} Teammate ${tree.bo.id}`].join(","), lifted.join(","));
    Assert.areEqual(["chats", `${ChatPlacesTests.mine} Teammate ${tree.grok.id}`].join(","), unplaced.join(","));
    Assert.areEqual("chats,chats", [await placeOf(qa), await placeOf(elsewhere)].join(","));
  }

  @TestMethod
  public async readsATeammatesManagerUnitsDirectReportsAndPlacedChatsInEachOrganization(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const tree = await ChatPlacesTests.treeAsync(host);
    const placed = await ChatPlacesTests.createAsync(host, OrganizationParent.teammate(tree.copilot.id));
    const read = async (teammate: Teammate): Promise<JsonObject[]> =>
      (await ChatPlacesTests.dispatchAsync(host, MethodName.OrganizationPlaceRead, new TeammateIdParams(teammate.id).toJson())).payload as JsonObject[];

    const top = await read(tree.copilot);
    const grokChat = await host.engine.openReportChatAsync(new OrganizationReportParams(tree.copilot.id, tree.grok.id));
    const after = await read(tree.copilot);
    const deep = await read(tree.nova);
    const unknown = await ChatPlacesTests.dispatchAsync(host, MethodName.OrganizationPlaceRead, new TeammateIdParams("gone").toJson());

    Assert.areEqual(JSON.stringify([{
      organizationId: ChatPlacesTests.mine, name: top[0]?.["name"], manager: null,
      units: [{ departmentId: tree.devs.id, name: "DEVS", leads: true }],
      reports: [{ teammateId: tree.bo.id, name: "Bo", chatId: null }, { teammateId: tree.grok.id, name: "Grok", chatId: null }],
      chats: [{ chatId: placed.id, title: "Plan" }]
    }]), JSON.stringify(top));
    Assert.areEqual(JSON.stringify([{ teammateId: tree.bo.id, name: "Bo", chatId: null }, { teammateId: tree.grok.id, name: "Grok", chatId: grokChat["chatId"] }]),
      JSON.stringify(after[0]?.["reports"]));
    Assert.areEqual(JSON.stringify({ teammateId: tree.bo.id, name: "Bo", chatId: null }), JSON.stringify(deep[0]?.["manager"]));
    Assert.areEqual(JSON.stringify([{ departmentId: tree.qa.id, name: "QA", leads: false }]), JSON.stringify(deep[0]?.["units"]));
    Assert.areEqual("[]", JSON.stringify(await read(tree.eve)));
    Assert.areEqual(ErrorCode.NotFound, unknown.info?.name);
  }

  @TestMethod
  public async opensADirectReportsChatOnceAndRefusesADeeperTeammateNamingTheReportToGoThroughAndAnyoneElse(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const tree = await ChatPlacesTests.treeAsync(host);
    const open = (teammate: Teammate, report: Teammate, organizationId: string | null = null): Promise<Response> =>
      ChatPlacesTests.dispatchAsync(host, MethodName.OrganizationReportChatOpen, new OrganizationReportParams(teammate.id, report.id, organizationId).toJson());

    const made = (await open(tree.copilot, tree.grok)).payload as JsonObject;
    const again = (await open(tree.copilot, tree.grok, ChatPlacesTests.mine)).payload as JsonObject;
    const deeper = await open(tree.copilot, tree.nova);
    const upward = await open(tree.grok, tree.copilot);
    const outside = await open(tree.copilot, tree.grok, "nowhere");
    const opened = await host.conversations.findAsync(String(made["chatId"]));

    Assert.areEqual(JSON.stringify({ organizationId: ChatPlacesTests.mine, chatId: made["chatId"], made: true }), JSON.stringify(made));
    Assert.areEqual(JSON.stringify({ organizationId: ChatPlacesTests.mine, chatId: made["chatId"], made: false }), JSON.stringify(again));
    Assert.areEqual(tree.grok.id, opened?.organizationChat?.teammateId);
    Assert.areEqual([ErrorCode.InvalidParams, ErrorCode.InvalidParams, ErrorCode.InvalidParams].join(","),
      [deeper, upward, outside].map(t => t.info?.name).join(","));
    Assert.areEqual([Resources.formatReportThrough("Nova", "Bo"), Resources.formatNotYourReport("Copilot"), Resources.formatNotYourReport("Grok")].join(","),
      [deeper, upward, outside].map(t => t.info?.message).join(","));
  }

  @TestMethod
  public async letsAUnitWithNoLeaderReportToThePersonAndTheLeaderOfAUnitInsideItManageItsOwnMembers(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const eve = await ChatPlacesTests.teammateAsync(host, "Eve");
    const bo = await ChatPlacesTests.teammateAsync(host, "Bo");
    const nova = await ChatPlacesTests.teammateAsync(host, "Nova");
    const type = await host.typeAsync();
    const studio = await host.organization.createAsync(new DepartmentCreateParams(ChatPlacesTests.mine, "Studio", type, OrganizationParent.person, null));
    await host.organization.setMemberAsync(new DepartmentMemberSetParams(ChatPlacesTests.mine, eve.id, studio.id));
    const lab = await host.organization.createAsync(new DepartmentCreateParams(ChatPlacesTests.mine, "Lab", type, OrganizationParent.department(studio.id), bo.id));
    await host.organization.setMemberAsync(new DepartmentMemberSetParams(ChatPlacesTests.mine, nova.id, lab.id));
    const read = async (teammate: Teammate): Promise<JsonObject | undefined> =>
      ((await ChatPlacesTests.dispatchAsync(host, MethodName.OrganizationPlaceRead, new TeammateIdParams(teammate.id).toJson())).payload as JsonObject[])[0];
    const open = (teammate: Teammate, report: Teammate): Promise<Response> =>
      ChatPlacesTests.dispatchAsync(host, MethodName.OrganizationReportChatOpen, new OrganizationReportParams(teammate.id, report.id).toJson());

    const places = [await read(eve), await read(bo), await read(nova)];
    const fromLeader = await open(bo, nova);
    const fromPeer = await open(eve, nova);

    Assert.areEqual(JSON.stringify([null, null, { teammateId: bo.id, name: "Bo", chatId: null }]), JSON.stringify(places.map(t => t?.["manager"])));
    Assert.areEqual(JSON.stringify([[], [{ teammateId: nova.id, name: "Nova", chatId: null }], []]), JSON.stringify(places.map(t => t?.["reports"])));
    Assert.isFalse(fromLeader.hasErrors, fromLeader.info?.message);
    Assert.areEqual(Resources.formatNotYourReport("Nova"), fromPeer.info?.message);
  }

  private static async treeAsync(host: CoreHost): Promise<PlaceTree> {
    const copilot = await ChatPlacesTests.teammateAsync(host, "Copilot");
    const grok = await ChatPlacesTests.teammateAsync(host, "Grok");
    const bo = await ChatPlacesTests.teammateAsync(host, "Bo");
    const nova = await ChatPlacesTests.teammateAsync(host, "Nova");
    const eve = await ChatPlacesTests.teammateAsync(host, "Eve");
    const type = await host.typeAsync();
    const devs = await host.organization.createAsync(new DepartmentCreateParams(ChatPlacesTests.mine, "DEVS", type, OrganizationParent.person, copilot.id));
    await host.organization.setMemberAsync(new DepartmentMemberSetParams(ChatPlacesTests.mine, grok.id, devs.id));
    const qa = await host.organization.createAsync(new DepartmentCreateParams(ChatPlacesTests.mine, "QA", type, OrganizationParent.department(devs.id), bo.id));
    await host.organization.setMemberAsync(new DepartmentMemberSetParams(ChatPlacesTests.mine, nova.id, qa.id));
    return new PlaceTree(copilot, grok, bo, nova, eve, devs, qa);
  }

  private static async teammateAsync(host: CoreHost, name: string): Promise<Teammate> {
    return await host.teammates.createAsync(new TeammateCreateParams(name, null, (await host.providerOfAsync()).id, Harness.Provider, null, null));
  }

  private static async createAsync(host: CoreHost, parent: OrganizationParent): Promise<Conversation> {
    const response = await ChatPlacesTests.dispatchAsync(host, MethodName.ConversationCreate,
      new ConversationCreateParams(null, "Plan", null, new ChatPlace(ChatPlacesTests.mine, parent)).toJson());
    Assert.isFalse(response.hasErrors, response.info?.message);
    return Conversation.fromJson(response.payload);
  }

  private static async membersAsync(host: CoreHost, chatId: string): Promise<string> {
    return (await host.conversations.listMembersAsync(new ConversationIdParams(chatId))).map(t => t.teammateId).sort().join(",");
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
