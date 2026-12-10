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
import type { IGitHubAccountAnswers } from "../../interfaces/i-github-account-answers.js";
import type { IPermissionDecider } from "../../interfaces/i-permission-decider.js";
import type { ISharedMcpAccountConsent } from "../../interfaces/i-shared-mcp-account-consent.js";
import { PermissionAsk } from "../../models/permission-ask.js";
import { Resources } from "../../resources.js";
import type { GitHubAccountAsks } from "./github-account-asks.js";

export class ChatAccountConsent implements ISharedMcpAccountConsent {
  private readonly conversationId: string;
  private readonly answers: IGitHubAccountAnswers;
  private readonly decider: IPermissionDecider;
  private readonly asks: GitHubAccountAsks;
  private readonly signal: AbortSignal;

  public constructor(conversationId: string, answers: IGitHubAccountAnswers, decider: IPermissionDecider, asks: GitHubAccountAsks, signal: AbortSignal) {
    this.conversationId = conversationId;
    this.answers = answers;
    this.decider = decider;
    this.asks = asks;
    this.signal = signal;
  }

  public async allowsAsync(login: string, origin: string): Promise<boolean> {
    return await this.asks.joinAsync(this.conversationId, login, () => this.askAsync(login, origin));
  }

  private async askAsync(login: string, origin: string): Promise<boolean> {
    const chat = await this.answers.findAsync(this.conversationId);
    if (Object.isNull(chat))
      return false;
    const known = chat.gitHubAccountAnswerOf(login);
    if (!Object.isNull(known))
      return known;
    const payload = new PermissionPayload(Resources.teamRunModule, origin, PermissionRisk.Medium, [
      new PermissionDetail(Resources.gitHubAccountLabel, PermissionDetailKind.Text, login),
      new PermissionDetail(Resources.gitHubOriginLabel, PermissionDetailKind.Text, origin)
    ]);
    const answer = await this.decider.decideAsync(
      new PermissionAsk(Resources.gitHubAccountAction, Resources.formatGitHubAccountTitle(login), payload.toJson(), true), this.signal);
    if (this.signal.aborted || Object.isNull(answer))
      return false;
    const isAllowed = answer === PermissionAnswer.AllowedAlways;
    await this.answers.setGitHubAccountAnswerAsync(this.conversationId, login, isAllowed);
    return isAllowed;
  }
}
