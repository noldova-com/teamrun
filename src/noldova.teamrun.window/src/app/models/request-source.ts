/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Chat } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { ChatStoreService } from "../services/chat-store.service";
import { OrganizationPlace } from "./organization-place";
import type { WaitingNote } from "./waiting-note";

export class RequestSource {
  public readonly chat: Chat | null;
  public readonly name: string;
  public readonly providerName: string | null;
  public readonly isNamesOwnChat: boolean;

  public constructor(note: WaitingNote, store: ChatStoreService) {
    this.chat = store.conversation(note.chatId);
    const owner = store.teammates().find(t => t.id === this.chat?.organizationChat?.teammateId);
    const provenance = store.workingReplies().find(t => t.id === note.messageId)?.provenance;
    const kind = provenance?.requested.kind ?? store.providers().find(t => t.id === owner?.providerId)?.kind;
    this.name = note.teammateName ?? owner?.name ?? Resources.wakeTeammateName;
    this.providerName = store.kinds().find(t => t.id === kind)?.displayName ?? null;
    this.isNamesOwnChat = !Object.isNull(this.chat) && !Object.isUndefined(owner) && owner.name === this.name && OrganizationPlace.isOwnChat(this.chat, [owner.id]);
  }

  public get shownTitle(): string | null {
    return this.isNamesOwnChat ? null : this.chat?.title ?? null;
  }
}
