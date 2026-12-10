/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { PermissionDetail, PermissionDetailKind, PermissionPayload, PermissionRisk } from "@noldova/teamrun.protocol";

import { PermissionAnswer } from "../../enums/permission-answer.js";
import type { IConversationsService } from "../../interfaces/i-conversations.service.js";
import type { ISharedMcpAccountConsent } from "../../interfaces/i-shared-mcp-account-consent.js";
import { PermissionAsk } from "../../models/permission-ask.js";
import { Resources } from "../../resources.js";
import type { ReplyRun } from "../engine/reply-run.js";

export class ChatAccountConsent implements ISharedMcpAccountConsent {
  private readonly conversationId: string;
  private readonly conversations: Pick<IConversationsService, "findAsync" | "setGitHubAccountAnswerAsync">;
  private readonly run: Pick<ReplyRun, "onPermissionRequested">;
  private readonly signal: AbortSignal;

  public constructor(conversationId: string, conversations: Pick<IConversationsService, "findAsync" | "setGitHubAccountAnswerAsync">,
    run: Pick<ReplyRun, "onPermissionRequested">, signal: AbortSignal) {
    this.conversationId = conversationId;
    this.conversations = conversations;
    this.run = run;
    this.signal = signal;
  }

  public async allowsAsync(login: string, origin: string): Promise<boolean> {
    const chat = await this.conversations.findAsync(this.conversationId);
    if (Object.isNull(chat))
      return false;
    const known = chat.gitHubAccountAnswerOf(login);
    if (!Object.isNull(known))
      return known;
    const payload = new PermissionPayload(Resources.sendMessageModule, origin, PermissionRisk.Medium, [
      new PermissionDetail(Resources.gitHubAccountLabel, PermissionDetailKind.Text, login),
      new PermissionDetail(Resources.gitHubOriginLabel, PermissionDetailKind.Text, origin)
    ]);
    const answer = await this.run.onPermissionRequested(
      new PermissionAsk(Resources.gitHubAccountAction, Resources.formatGitHubAccountTitle(login), payload.toJson(), true), this.signal);
    if (this.signal.aborted)
      return false;
    const isAllowed = answer === PermissionAnswer.AllowedAlways;
    await this.conversations.setGitHubAccountAnswerAsync(this.conversationId, login, isAllowed);
    return isAllowed;
  }
}
