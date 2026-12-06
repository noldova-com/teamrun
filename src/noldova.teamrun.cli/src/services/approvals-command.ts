/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CliCommandResult } from "@noldova/desktop.cli";
import { Approval, ApprovalListParams, ApprovalStatus, MethodName } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { CommandValues } from "./command-values.js";
import type { RuntimeClient } from "./runtime-client.js";
import { TeamRunCommand } from "./teamrun-command.js";

export class ApprovalsCommand extends TeamRunCommand {
  public readonly name: string = Resources.approvalsCommand;

  public constructor(client: RuntimeClient) {
    super(client);
  }

  protected async runAsync(values: CommandValues, signal: AbortSignal): Promise<CliCommandResult> {
    const listed = await this.readAsync(values.readText(Resources.chatIdValue), null, signal);
    const approvals = values.isSet(Resources.pendingValue) ? listed.filter(t => t.status === ApprovalStatus.Pending) : listed;
    return new CliCommandResult(approvals.map(t => t.toJson()), Resources.formatList(approvals.map(t => Resources.formatApproval(t))));
  }

  private async readAsync(chatId: string, afterId: string | null, signal: AbortSignal): Promise<readonly Approval[]> {
    const listed = await this.client.listAsync(MethodName.ApprovalList, new ApprovalListParams(chatId, afterId).toJson(), signal, t => Approval.fromJson(t));
    const page = listed.filter(t => Object.isNull(afterId) || t.id > afterId);
    const last = page.at(-1);
    return Object.isUndefined(last) ? page : [...page, ...await this.readAsync(chatId, last.id, signal)];
  }
}
