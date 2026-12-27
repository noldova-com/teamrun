/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  Chat, ChatListMark, ChatListParams, ChatListPart, ChatListPartParams, ChatSearchHit, Department, ErrorCode, EventName, Harness, MethodName, Organization,
  OrganizationChat, OrganizationIdParams, OrganizationParent, Teammate, TeammatePlacement
} from "@noldova/teamrun.protocol";

import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ConversationActions } from "../../../src/app/services/conversation-actions";
import { EngineResync } from "../../../src/app/services/engine-resync";
import { OrganizationCatalog } from "../../../src/app/services/organization-catalog";
import { OrganizationTabs } from "../../../src/app/services/organization-tabs";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { RefusedError } from "../../fixtures/refused-error.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { UnhandledRejections } from "../../fixtures/unhandled-rejections.fixture";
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

  function titles(): readonly (readonly (string | null | undefined)[])[] {
    return context.updates.map(t => [t.instance, t.update.title]);
  }

  function plainOf(chat: Chat): Chat {
    return new Chat(chat.id, null, chat.title, SampleData.timestamp, SampleData.timestamp);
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

  it("shortens the name of either tab once the other of the same name closes, and shows both organizations again when it opens again", async () => {
    OrganizationTabs.register(context, store);
    const both = [["s1", "Builder · Sample Studio"], ["g1", "Builder · Garden"]];
    for (const left of ["s1", "g1"]) {
      context.openConversationIds.set(new Set(["s1", "g1"]));
      await Wait.until(() => expect(titles().slice(-2).toSorted()).toEqual(both.toSorted()));
      context.updates.length = 0;

      context.openConversationIds.set(new Set([left]));

      await Wait.until(() => expect(titles()).toEqual([[left, "Builder"]]));
      context.updates.length = 0;
    }
  });

  it("gives a tab back its chat's own title without the icon and the place once its organization is deleted, and shortens the one that shared its name", async () => {
    OrganizationTabs.register(context, store);
    context.openConversationIds.set(new Set(["s1", "g1", "g2"]));
    await Wait.until(() => expect(titles()).toEqual([["s1", "Builder · Sample Studio"], ["g1", "Builder · Garden"], ["g2", "Writer"]]));
    context.updates.length = 0;

    context.emit(EventName.OrganizationRemoved, new OrganizationIdParams("studio").toJson());

    await Wait.until(() => expect(changes()).toEqual([["s1", "Organization · Builder", null, null], ["g1", "Builder", "Organization · Garden · Builder", "lan"]]));
    context.updates.length = 0;
    chats = [plainOf(inStudio), inGarden, writer];
    await store.initialize();
    await Promise.resolve();
    expect(changes()).toEqual([]);
  });

  it("gives a tab back its chat's own title, a chosen one too, once its teammate leaves the organization or is deleted", async () => {
    chats = [inStudio, inGarden, writer.withChosenTitle("Spring texts", SampleData.timestamp)];
    await store.initialize();
    OrganizationTabs.register(context, store);
    context.openConversationIds.set(new Set(["s1", "g2"]));
    await Wait.until(() => expect(titles()).toEqual([["s1", "Builder"], ["g2", "Spring texts"]]));
    context.updates.length = 0;

    context.emit(EventName.OrganizationChanged, organizationOf("studio", "Sample Studio", [development, tools], []).toJson());
    await Wait.until(() => expect(changes()).toEqual([["s1", "Organization · Builder", null, null]]));
    context.updates.length = 0;
    teammates = [teammateOf("builder", "Builder")];
    await store.initialize();

    await Wait.until(() => expect(changes()).toEqual([["g2", "Spring texts", null, null]]));
  });

  it("leaves the tab of a deleted chat alone", async () => {
    OrganizationTabs.register(context, store);
    context.openConversationIds.set(new Set(["s1", "g2"]));
    await Wait.until(() => expect(titles()).toEqual([["s1", "Builder"], ["g2", "Writer"]]));
    context.updates.length = 0;

    context.answer(MethodName.ChatListMembers, () => {
      throw new RefusedError("The chat is gone.", ErrorCode.NotFound, "s1");
    });
    chats = [inGarden, writer];
    await store.initialize();
    await Wait.until(() => expect(store.conversation("s1")).toBeNull());
    await Promise.resolve();

    expect(changes()).toEqual([]);
  });

  describe("while no view has loaded the chats, as after a restart with only background tabs", () => {
    let fresh: FakeWindowPartContext;
    let watched: ChatStoreService;

    beforeEach(() => {
      OrganizationCatalog.release(context);
      ChatStoreService.release(context);
      fresh = SampleData.createContext().answer(MethodName.ChatList, t => Object.isNull(ChatListParams.fromJson(t).projectId) ? chats.map(u => u.toJson()) : [])
        .answer(MethodName.TeammateList, () => teammates.map(t => t.toJson()))
        .answer(MethodName.OrganizationList, () => [studio.toJson(), garden.toJson()]);
      context = fresh;
      watched = ChatStoreService.watch(fresh);
    });

    it("gives the open tabs their look, and follows a closed duplicate, a rename, a move and a deletion, without loading the chats in full", async () => {
      fresh.openConversationIds.set(new Set(["s1", "g1"]));
      OrganizationTabs.register(fresh, watched);
      await Wait.until(() => expect(changes().toSorted()).toEqual([
        ["g1", "Builder · Garden", "Organization · Garden · Builder", "lan"],
        ["s1", "Builder · Sample Studio", "Organization · Sample Studio · Development · Tools · Builder", "lan"]
      ]));
      fresh.updates.length = 0;

      fresh.openConversationIds.set(new Set(["s1"]));
      await Wait.until(() => expect(titles()).toEqual([["s1", "Builder"]]));
      teammates = [teammateOf("builder", "Maker"), teammateOf("writer", "Writer")];
      fresh.emit(EventName.StateInvalidated, null);
      await Wait.until(() => expect(titles().at(-1)).toEqual(["s1", "Maker"]));
      const moved = [new TeammatePlacement("builder", OrganizationParent.department("d1"), 0)];
      fresh.emit(EventName.OrganizationChanged, organizationOf("studio", "Sample Studio", [development, tools], moved).toJson());
      await Wait.until(() => expect(changes().at(-1)).toEqual(["s1", "Maker", "Organization · Sample Studio · Development · Maker", "lan"]));
      fresh.emit(EventName.OrganizationRemoved, new OrganizationIdParams("studio").toJson());
      await Wait.until(() => expect(changes().at(-1)).toEqual(["s1", "Organization · Builder", null, null]));

      expect([watched.loaded(), fresh.count(MethodName.ProjectList)]).toEqual([false, 0]);
    });

    it("gives a tab its look when its chat is in a later part of the list", async () => {
      fresh.answer(MethodName.ChatListPart, t => Object.isNull(ChatListPartParams.fromJson(t).after)
        ? new ChatListPart([writer], new ChatListMark(writer.updatedAt, writer.id)).toJson() : new ChatListPart([inStudio], null).toJson());
      fresh.openConversationIds.set(new Set(["s1"]));
      OrganizationTabs.register(fresh, watched);

      await Wait.until(() => expect(titles()).toEqual([["s1", "Builder"]]));
    });

    it("gives a tab back its chat's own title once its teammate is deleted, and leaves the tab of a deleted chat alone", async () => {
      fresh.openConversationIds.set(new Set(["s1", "g2"]));
      OrganizationTabs.register(fresh, watched);
      await Wait.until(() => expect(titles().toSorted()).toEqual([["g2", "Writer"], ["s1", "Builder"]]));
      fresh.updates.length = 0;
      teammates = [teammateOf("builder", "Builder")];
      chats = [inGarden, writer];
      fresh.emit(EventName.StateInvalidated, null);

      await Wait.until(() => expect(changes()).toEqual([["g2", "Organization · Writer", null, null]]));
      expect(watched.loaded()).toBe(false);
    });

    it("reads again when the runtime starts again or its state changes, also during a read, and no more once a view has loaded the chats", async () => {
      fresh.openConversationIds.set(new Set(["s1"]));
      OrganizationTabs.register(fresh, watched);
      teammates = [teammateOf("builder", "Maker"), teammateOf("writer", "Writer")];
      fresh.emit(EventName.StateInvalidated, null);
      await Wait.until(() => expect(titles().at(-1)).toEqual(["s1", "Maker"]));
      expect(fresh.count(MethodName.TeammateList)).toBe(2);
      teammates = [teammateOf("builder", "Crafter"), teammateOf("writer", "Writer")];
      EngineResync.request(fresh);
      await Wait.until(() => expect(titles().at(-1)).toEqual(["s1", "Crafter"]));

      ChatStoreService.of(fresh);
      await Wait.until(() => expect([watched.loaded(), watched.isBusy()]).toEqual([true, false]));
      const [reads, loads] = [fresh.count(MethodName.TeammateList), fresh.count(MethodName.ProjectList)];
      fresh.emit(EventName.StateInvalidated, null);
      await Wait.until(() => expect(fresh.count(MethodName.ProjectList)).toBe(loads + 1));
      await Wait.until(() => expect(watched.isBusy()).toBe(false));

      expect(fresh.count(MethodName.TeammateList)).toBe(reads + 1);
    });

    it("keeps the tabs' look when a read fails or answers something else, and reads again on the next change", async () => {
      fresh.openConversationIds.set(new Set(["s1"]));
      OrganizationTabs.register(fresh, watched);
      await Wait.until(() => expect(titles()).toEqual([["s1", "Builder"]]));

      fresh.fail(MethodName.TeammateList, "Not now.");
      fresh.emit(EventName.StateInvalidated, null);
      await Wait.until(() => expect(fresh.count(MethodName.TeammateList)).toBe(2));
      fresh.answer(MethodName.TeammateList, () => "nothing");
      fresh.emit(EventName.StateInvalidated, null);
      await Wait.until(() => expect(fresh.count(MethodName.TeammateList)).toBe(3));
      const kept = titles();
      fresh.answer(MethodName.TeammateList, () => [teammateOf("builder", "Maker").toJson()]);
      fresh.emit(EventName.StateInvalidated, null);

      await Wait.until(() => expect([kept, titles().at(-1)]).toEqual([[["s1", "Builder"]], ["s1", "Maker"]]));
    });

    it("lets a fault that isn't a failed request or a bad reply through a read", async () => {
      const failures = UnhandledRejections.catch();
      try {
        fresh.answer(MethodName.TeammateList, () => {
          throw new TypeError("A fault in the list.");
        });
        OrganizationTabs.register(fresh, watched);

        await Wait.until(() => expect(failures.reasons.map(t => t instanceof TypeError)).toEqual([true]));
      }
      finally {
        failures.stop();
      }
    });

    it("follows nothing once released", async () => {
      fresh.openConversationIds.set(new Set(["s1"]));
      OrganizationTabs.register(fresh, watched);
      await Wait.until(() => expect(titles()).toEqual([["s1", "Builder"]]));

      OrganizationTabs.release(fresh);
      fresh.openConversationIds.set(new Set());
      fresh.openConversationIds.set(new Set(["g2"]));
      fresh.emit(EventName.StateInvalidated, null);
      await Promise.resolve();

      expect([titles(), fresh.count(MethodName.TeammateList)]).toEqual([[["s1", "Builder"]], 1]);
    });
  });
});
