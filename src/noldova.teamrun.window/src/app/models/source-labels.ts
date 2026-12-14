/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources";
import type { ChatStoreService } from "../services/chat-store.service";
import type { OrganizationCatalog } from "../services/organization-catalog";
import { OrganizationPlace } from "./organization-place";

export class SourceLabels {
  public constructor(private readonly store: ChatStoreService, private readonly organizations: OrganizationCatalog) {
  }

  public chatLabelOf(name: string, chatId: string | null): string | null {
    if (Object.isNull(chatId))
      return null;
    const chat = this.store.conversation(chatId);
    if (Object.isNull(chat))
      return Resources.sentChatGone;
    const ids = this.store.teammates().filter(t => t.name === name).map(t => t.id);
    const place = OrganizationPlace.of(chat, ids, this.organizations.organizations());
    return Object.isNull(place) ? Resources.formatSentChat(chat.title) : Resources.formatOrganizationPlace(place);
  }
}
