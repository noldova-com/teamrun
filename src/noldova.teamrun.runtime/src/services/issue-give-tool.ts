/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import {
  type IToolHandler,
  MethodFailureException,
  type ToolCall,
  ToolContent,
  ToolFailure,
  ToolFailureCode,
  ToolFailureException,
  ToolResult
} from "@noldova/desktop.runtime";
import { IssueAddress } from "@noldova/teamrun.core";

import type { IGitHubItem } from "../interfaces/i-github-item.js";
import type { IGitHubReferences } from "../interfaces/i-github-references.js";
import { Resources } from "../resources.js";

export class IssueGiveTool implements IToolHandler {
  private readonly giver: IToolHandler;
  private readonly find: () => IGitHubReferences | null;
  private readonly timeout: number;

  public constructor(giver: IToolHandler, find: () => IGitHubReferences | null, timeout: number = Resources.issueReadTimeout) {
    this.giver = giver;
    this.find = find;
    this.timeout = timeout;
  }

  public static isGitHubReferences(service: object): service is IGitHubReferences {
    return "readAsync" in service && typeof service.readAsync === "function" && "canReadAsync" in service && typeof service.canReadAsync === "function";
  }

  public async handleAsync(call: ToolCall): Promise<ToolResult> {
    const { [Resources.issueArgument]: issue, [Resources.teammateIdArgument]: teammateId } = call.arguments;
    const address = Object.isString(issue) && Object.isString(teammateId) ? IssueAddress.parse(issue) : null;
    const unread = Object.isNull(address) ? null : await this.checkAsync(address, call.signal);
    const result = await this.giver.handleAsync(call);
    return Object.isNull(unread) ? result
      : new ToolResult([ToolContent.fromText(unread, Resources.formatToolOrigin(Resources.giveIssueTool))]);
  }

  private async checkAsync(address: IssueAddress, signal: AbortSignal): Promise<string | null> {
    const name = Resources.formatIssueName(address.path, address.number);
    const references = this.find();
    if (Object.isNull(references))
      return Resources.formatIssueGivenUnread(name, Resources.gitHubNotOn);
    const limit = AbortSignal.timeout(this.timeout);
    const stop = AbortSignal.any([signal, limit]);
    let item: IGitHubItem | null;
    try {
      item = await references.readAsync(address.host, address.path, address.number, stop);
      if (Object.isNull(item) && !await references.canReadAsync(address.host, address.path, stop))
        return Resources.formatIssueGivenUnread(name, Resources.gitHubRepositoryHidden);
    }
    catch (error) {
      signal.throwIfAborted();
      if (limit.aborted)
        return Resources.formatIssueGivenUnread(name, Resources.gitHubTooSlow);
      if (error instanceof MethodFailureException)
        return Resources.formatIssueGivenUnread(name, error.failure.message);
      throw error;
    }
    const refusal = Object.isNull(item) ? Resources.formatIssueNotFound(name)
      : item.kind !== Resources.gitHubIssueKind ? Resources.formatNotAnIssue(name)
      : Object.isNull(item.closedAt) ? null : Resources.formatIssueClosed(name);
    if (!Object.isNull(refusal))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, refusal));
    return null;
  }
}
