/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import {
  Chat, ChatListParams, Department, MethodName, Organization, OrganizationChat, OrganizationParent, TeammatePlacement
} from "@noldova/teamrun.protocol";

import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { SampleData } from "./sample-data.fixture";

export class OrganizationChats {
  public static readonly operations: Department = new Department("d1", "Operations", "department", OrganizationParent.person, null, 0, "c", "u");
  public static readonly organization: Organization = SampleData.organizationOf([OrganizationChats.operations],
    [new TeammatePlacement("bob", OrganizationParent.department("d1"), 0), new TeammatePlacement("alice", OrganizationParent.person, 1)]);
  public static readonly bob: Chat = OrganizationChats.chatOf("org-bob", "Organization · Bob", "my-organization", "bob");
  public static readonly alice: Chat = OrganizationChats.chatOf("org-alice", "Organization · Alice", "my-organization", "alice");
  public static readonly removed: Chat = OrganizationChats.chatOf("org-offline", "Organization · Offline", "my-organization", "offline");
  public static readonly elsewhere: Chat = OrganizationChats.chatOf("org-elsewhere", "Organization · Bob elsewhere", "other-organization", "bob");
  public static readonly renamed: Chat = OrganizationChats.chatOf("org-renamed", "Bob's desk", "other-organization", "bob", true);

  public static answer(context: FakeWindowPartContext, others: readonly Chat[] = []): void {
    context.answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? [SampleData.conversation.toJson()]
      : [OrganizationChats.bob, OrganizationChats.alice, OrganizationChats.removed, OrganizationChats.elsewhere, ...others].map(u => u.toJson()))
      .answer(MethodName.OrganizationList, () => [OrganizationChats.organization.toJson()]);
  }

  private static chatOf(id: string, title: string, organizationId: string, teammateId: string, isRenamed: boolean = false): Chat {
    return new Chat(id, null, title, SampleData.timestamp, SampleData.timestamp, false, null, null, false, null, false, [], false, isRenamed, null,
      new OrganizationChat(organizationId, teammateId));
  }
}
