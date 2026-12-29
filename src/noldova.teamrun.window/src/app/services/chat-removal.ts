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
import { ChatAction } from "../enums/chat-action";
import { ConfirmRequest } from "../models/confirm-request";
import type { ChatStoreService } from "./chat-store.service";
import { ConversationActions } from "./conversation-actions";

export class ChatRemoval {
  public static async requestAsync(store: ChatStoreService, conversation: Chat): Promise<ConfirmRequest | null> {
    const count = Object.isNull(conversation.projectId) ? await store.countFolderFilesAsync(conversation.id, ChatAction.DeleteChat) : 0;
    if (Object.isNull(count))
      return null;
    const kept = Object.isNull(conversation.attachedFolder) ? String.empty
      : ` ${Resources.formatAttachedFolderKept(ConversationActions.folderNameOf(conversation.attachedFolder))}`;
    return count === 0
      ? new ConfirmRequest(Resources.deleteTitle, `${Resources.formatDeleteText(conversation.title)}${kept}`, Resources.deleteConversationLabel, null, true)
      : new ConfirmRequest(Resources.deleteTitle, `${Resources.formatDeleteWithFilesText(conversation.title, count)}${kept}`, Resources.deleteConversationLabel,
        Resources.moveToFolderLabel, true);
  }
}
