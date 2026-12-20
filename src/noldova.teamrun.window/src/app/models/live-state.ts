/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Message, MessageStatus } from "@noldova/teamrun.protocol";
import { ToolCallStatus } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import type { ChatStoreService } from "../services/chat-store.service";
import type { FormatterService } from "../services/formatter.service";

export class LiveState {
  public constructor(private readonly store: ChatStoreService, private readonly formatter: FormatterService) {
  }

  public liveIn(replies: readonly Message[]): Message | null {
    return this.formatter.askingIn(replies) ?? this.formatter.newestActiveIn(replies);
  }

  public writtenOf(live: Message): string | null {
    return Object.isNull(this.of(live)) ? this.formatter.writtenLineOf(live, this.store.folderOf(live.chatId)) : null;
  }

  public of(live: Message): string | null {
    const retry = this.store.retryingReplies().get(live.id);
    if (this.store.isCancelling(live.id))
      return Resources.stoppingLabel;
    if (!Object.isUndefined(retry))
      return Resources.formatRetrying(retry.attempt, retry.maximum, retry.reason);
    if (this.store.savingCheckpointReplies().has(live.id))
      return Resources.savingCheckpointLabel;
    if (this.store.compactingReplies().has(live.id))
      return Resources.compactingLabel;
    if (this.formatter.isWaitingForTurn(live))
      return Resources.waitingForTurnLabel;
    return live.status === MessageStatus.AwaitingApproval ? Resources.workStepEndings[ToolCallStatus.AwaitingPermission] : null;
  }
}
