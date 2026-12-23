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
    const listed = await this.readAsync(values.readText(Resources.chatIdValue), [], signal);
    const approvals = (values.isSet(Resources.pendingValue) ? listed.filter(t => t.status === ApprovalStatus.Pending) : listed)
      .map(t => t.withoutTypedText());
    return new CliCommandResult(approvals.map(t => t.toJson()), Resources.formatList(approvals.map(t => Resources.formatApproval(t))));
  }

  private async readAsync(chatId: string, held: readonly Approval[], signal: AbortSignal): Promise<readonly Approval[]> {
    const params = new ApprovalListParams(chatId, held.at(-1)?.id ?? null);
    const page = (await this.client.listAsync(MethodName.ApprovalList, params.toJson(), signal, t => Approval.fromJson(t))).filter(t => !held.some(u => u.id === t.id));
    return page.length === 0 ? held : this.readAsync(chatId, [...held, ...page], signal);
  }
}
