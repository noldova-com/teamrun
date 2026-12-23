/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  Chat, ChatListParams, ChatSearchHit, Department, EventName, Harness, MethodName, Organization, OrganizationChat, OrganizationParent, Teammate,
  TeammatePlacement
} from "@noldova/teamrun.protocol";

import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ConversationActions } from "../../../src/app/services/conversation-actions";
import { OrganizationCatalog } from "../../../src/app/services/organization-catalog";
import { OrganizationTabs } from "../../../src/app/services/organization-tabs";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("OrganizationTabs", () => {
  const development = new Department("d1", "Development", "department", OrganizationParent.person, null, 0, "c", "u");
  const tools = new Department("d2", "Tools", "department", OrganizationParent.department("d1"), null, 0, "c", "u");
  const studio = organizationOf("studio", "Sample Studio", [development, tools], [new TeammatePlacement("builder", OrganizationParent.department("d2"), 0)]);
  const garden = organizationOf("garden", "Garden", [],
    [new TeammatePlacement("builder", OrganizationParent.person, 0), new TeammatePlacement("writer", OrganizationParent.person, 1)]);
  const inStudio = chatOf("s1", "Organization · Builder", "studio", "builder");
  const inGarden = chatOf("g1", "Organization · Builder", "garden", "builder");
  const writer = chatOf("g2", "Organization · Writer", "garden", "writer");
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let chats: readonly Chat[];
  let teammates: readonly Teammate[];

  beforeEach(async () => {
    chats = [inStudio, inGarden, writer];
    teammates = [teammateOf("builder", "Builder"), teammateOf("writer", "Writer")];
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => Object.isNull(ChatListParams.fromJson(t).projectId) ? chats.map(u => u.toJson()) : [SampleData.conversation.toJson()])
      .answer(MethodName.TeammateList, () => teammates.map(t => t.toJson()))
      .answer(MethodName.OrganizationList, () => [studio.toJson(), garden.toJson()]);
    store = ChatStoreService.of(context);
    await Wait.until(() => expect([store.loaded(), OrganizationCatalog.of(context).listed()]).toEqual([true, true]));
  });

  afterEach(() => {
    OrganizationTabs.release(context);
    OrganizationCatalog.release(context);
    ChatStoreService.release(context);
  });

  function teammateOf(id: string, name: string): Teammate {
    return new Teammate(id, name, null, "a1", Harness.Provider, "gpt-5", "high", SampleData.timestamp, SampleData.timestamp);
  }

  function organizationOf(id: string, name: string, departments: readonly Department[], placements: readonly TeammatePlacement[]): Organization {
    return new Organization(id, name, null, 0, SampleData.timestamp, SampleData.timestamp, [SampleData.departmentType], departments, placements);
  }

  function chatOf(id: string, title: string, organizationId: string, teammateId: string): Chat {
    return new Chat(id, null, title, SampleData.timestamp, SampleData.timestamp, false, null, null, false, null, false, [], false, false, null,
      new OrganizationChat(organizationId, teammateId));
  }

  function changes(): readonly (readonly (string | null | undefined)[])[] {
    return context.updates.map(t => [t.instance, t.update.title, t.update.tooltip, t.update.imageGlyph]);
  }

  it("opens an Organization chat's tab with the teammate's name, the Organization view's icon and the whole place as its tooltip, and another chat's with its title", () => {
    ConversationActions.open(context, store, inStudio);
    ConversationActions.open(context, store, writer, false);
    ConversationActions.open(context, store, SampleData.conversation);

    expect(context.openedDocuments.map(t => [t.instance, t.title, t.options])).toEqual([
      ["s1", "Builder", { preview: true, breadcrumb: ["Chats"], imageGlyph: "lan", tooltip: "Organization · Sample Studio · Development · Tools · Builder" }],
      ["g2", "Writer", { preview: false, breadcrumb: ["Chats"], imageGlyph: "lan", tooltip: "Organization · Garden · Writer" }],
      ["c1", "First", { preview: true, breadcrumb: ["repo"] }]
    ]);
  });

  it("opens a found message's Organization chat with the tab of its teammate, not with the whole title the search gave", async () => {
    await ConversationActions.show(context, store, new ChatSearchHit("g2", null, "Organization · Writer", null, "", SampleData.timestamp, null), null);

    expect(context.openedDocuments.map(t => [t.instance, t.title, t.options]))
      .toEqual([["g2", "Writer", { breadcrumb: ["Chats"], imageGlyph: "lan", tooltip: "Organization · Garden · Writer" }]]);
  });

  it("keeps a title the person chose in the tab, and puts it before the place in the tooltip", () => {
    ConversationActions.open(context, store, writer.withChosenTitle("Spring texts", SampleData.timestamp));

    expect([context.openedDocuments[0]?.title, context.openedDocuments[0]?.options?.tooltip]).toEqual(["Spring texts", "Spring texts · Organization · Garden · Writer"]);
  });

  it("opens a chat with its own title while its teammate or its organization is unknown", () => {
    ConversationActions.open(context, store, chatOf("x1", "Organization · Gone", "studio", "gone"));
    ConversationActions.open(context, store, chatOf("x2", "Organization · Builder", "gone", "builder"));

    expect(context.openedDocuments.map(t => [t.title, t.options?.tooltip])).toEqual([["Organization · Gone", undefined], ["Organization · Builder", undefined]]);
  });

  it("gives each open tab its look once, in the background too, and follows a renamed teammate, unit and organization, a move and a new title", async () => {
    OrganizationTabs.register(context, store);
    expect(changes()).toEqual([]);

    context.openConversationIds.set(new Set(["s1", "c1"]));
    await Wait.until(() => expect(changes()).toEqual([["s1", "Builder", "Organization · Sample Studio · Development · Tools · Builder", "lan"]]));
    context.updates.length = 0;

    const tooling = new Department("d2", "Tooling", "department", OrganizationParent.department("d1"), null, 0, "c", "u");
    context.emit(EventName.OrganizationChanged, organizationOf("studio", "Big Studio", [development, tooling], studio.placements).toJson());
    await Wait.until(() => expect(changes()).toEqual([["s1", "Builder", "Organization · Big Studio · Development · Tooling · Builder", "lan"]]));
    const moved = [new TeammatePlacement("builder", OrganizationParent.department("d1"), 0)];
    context.emit(EventName.OrganizationChanged, organizationOf("studio", "Big Studio", [development, tools], moved).toJson());
    await Wait.until(() => expect(changes().at(-1)).toEqual(["s1", "Builder", "Organization · Big Studio · Development · Builder", "lan"]));

    teammates = [teammateOf("builder", "Maker"), teammateOf("writer", "Writer")];
    chats = [chatOf("s1", "Organization · Maker", "studio", "builder"), inGarden, writer];
    await store.initialize();
    await Wait.until(() => expect(changes().at(-1)).toEqual(["s1", "Maker", "Organization · Big Studio · Development · Maker", "lan"]));
    chats = [inStudio.withChosenTitle("Next release", SampleData.timestamp), inGarden, writer];
    await store.initialize();
    await Wait.until(() => expect(changes().at(-1)).toEqual(["s1", "Next release", "Next release · Organization · Big Studio · Development · Maker", "lan"]));
  });

  it("adds each organization's name to two open tabs of the same teammate's name, only while both are open and neither has a title of its own", async () => {
    OrganizationTabs.register(context, store);
    context.openConversationIds.set(new Set(["s1", "g2"]));
    await Wait.until(() => expect(changes().map(t => [t[0], t[1]])).toEqual([["s1", "Builder"], ["g2", "Writer"]]));
    context.updates.length = 0;

    ConversationActions.open(context, store, inGarden);
    expect(context.openedDocuments.at(-1)?.title).toBe("Builder · Garden");
    context.openConversationIds.set(new Set(["s1", "g1", "g2"]));
    await Wait.until(() => expect(changes().map(t => [t[0], t[1]])).toEqual([["s1", "Builder · Sample Studio"], ["g1", "Builder · Garden"]]));
    context.updates.length = 0;

    chats = [inStudio, inGarden.withChosenTitle("Beds", SampleData.timestamp), writer];
    await store.initialize();
    await Wait.until(() => expect(changes().map(t => [t[0], t[1]])).toEqual([["s1", "Builder"], ["g1", "Beds"]]));
  });

  it("waits for the chats to load, and follows nothing once released", async () => {
    const fresh = SampleData.createContext().answer(MethodName.ChatList, t => Object.isNull(ChatListParams.fromJson(t).projectId) ? [inStudio.toJson()] : [])
      .answer(MethodName.TeammateList, () => teammates.map(t => t.toJson()))
      .answer(MethodName.OrganizationList, () => [studio.toJson()]);
    fresh.openConversationIds.set(new Set(["s1"]));
    const watched = ChatStoreService.watch(fresh);
    OrganizationTabs.register(fresh, watched);
    const before = fresh.updates.length;
    ChatStoreService.of(fresh);
    await Wait.until(() => expect(fresh.updates.map(t => t.update.title)).toEqual(["Builder"]));

    OrganizationTabs.release(fresh);
    fresh.openConversationIds.set(new Set());
    fresh.openConversationIds.set(new Set(["s1"]));
    await Promise.resolve();

    expect([before, fresh.updates.length]).toEqual([0, 1]);
    OrganizationCatalog.release(fresh);
    ChatStoreService.release(fresh);
  });
});
