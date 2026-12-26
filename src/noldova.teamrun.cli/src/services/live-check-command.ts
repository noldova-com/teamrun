/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";
import { setTimeout as delayAsync } from "node:timers/promises";

import type { JsonObject } from "@noldova/context.json";
import { CliCommandException, CliCommandResult } from "@noldova/desktop.cli";
import {
  Chat, ChatCreateParams, ChatIdParams, DetailKind, Harness, Message, MessageListParams, MessageSendParams, MessageSendResult, MessageStatus,
  MethodName, type Provider, Teammate, TeammateCreateParams, TeammateIdParams
} from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { CommandValues } from "./command-values.js";
import type { RuntimeClient } from "./runtime-client.js";
import { TeamRunCommand } from "./teamrun-command.js";

export class LiveCheckCommand extends TeamRunCommand {
  public readonly name: string = Resources.liveCheckCommand;

  public constructor(client: RuntimeClient) {
    super(client);
  }

  protected async runAsync(values: CommandValues, signal: AbortSignal): Promise<CliCommandResult> {
    const provider = await this.client.findProviderAsync(values.readText(Resources.providerValue), signal);
    const prompt = values.readText(Resources.promptValue);
    const startedAt = Date.now();
    const teammate = await this.teammateAsync(provider, signal);
    let chatId: string | null = null;
    let result: CliCommandResult;
    try {
      const created = new ChatCreateParams(null, Resources.liveCheckTitle, teammate.id);
      chatId = Chat.fromJson(await this.client.requestAsync(MethodName.ChatCreate, created.toJson(), signal)).id;
      result = await this.checkAsync(provider, prompt, chatId, startedAt, signal);
    }
    catch (error) {
      const text = await this.cleanedAsync(Resources.formatReason(error), chatId, teammate, signal);
      if (Object.isNull(text) || signal.aborted)
        throw error;
      throw error instanceof CliCommandException ? new CliCommandException(error.code, text, error.details)
        : new CliCommandException(Resources.liveCheckFailedCode, text);
    }
    const text = await this.cleanedAsync(result.text, chatId, teammate, signal);
    return Object.isNull(text) ? result : new CliCommandResult(result.value, text);
  }

  private async teammateAsync(provider: Provider, signal: AbortSignal): Promise<Teammate> {
    const params = new TeammateCreateParams(Resources.formatLiveCheckTeammate(randomUUID()), null, provider.id, Harness.Provider, null, null, null, null, null, [],
      false, [], true, true);
    return Teammate.fromJson(await this.client.requestAsync(MethodName.TeammateCreate, params.toJson(), signal));
  }

  private async cleanedAsync(text: string, chatId: string | null, teammate: Teammate, signal: AbortSignal): Promise<string | null> {
    if (!Object.isNull(chatId) && !await this.deletedAsync(MethodName.ChatDelete, new ChatIdParams(chatId).toJson(), signal))
      return Resources.formatLiveCheckLeft(text, chatId, teammate.name);
    return await this.deletedAsync(MethodName.TeammateDelete, new TeammateIdParams(teammate.id).toJson(), signal) ? null
      : Resources.formatLiveCheckLeft(text, null, teammate.name);
  }

  private async checkAsync(provider: Provider, prompt: string, chatId: string, startedAt: number, signal: AbortSignal): Promise<CliCommandResult> {
    const params = new MessageSendParams(chatId, prompt, null, null);
    const sent = MessageSendResult.fromJson(await this.client.requestAsync(MethodName.MessageSend, params.toJson(), signal));
    const started = sent.replies[0];
    if (Object.isUndefined(started))
      throw new CliCommandException(Resources.liveCheckFailedCode, Resources.liveCheckNoReply);
    const reply = await this.settledAsync(chatId, started, signal);
    if (reply.status === MessageStatus.AwaitingApproval)
      await this.client.requestAsync(MethodName.ChatCancel, new ChatIdParams(chatId).toJson(), signal);
    return LiveCheckCommand.resultOf(provider, prompt, reply, Date.now() - startedAt);
  }

  private async deletedAsync(method: MethodName, params: JsonObject, signal: AbortSignal): Promise<boolean> {
    try {
      await this.client.requestAsync(method, params, signal);
      return true;
    }
    catch {
      return false;
    }
  }

  private async settledAsync(chatId: string, started: Message, signal: AbortSignal): Promise<Message> {
    const params = new MessageListParams(chatId, started.sequence > 0 ? started.sequence - 1 : null);
    for (;;) {
      const messages = await this.client.listAsync(MethodName.MessageList, params.toJson(), signal, t => Message.fromJson(t));
      const reply = messages.find(t => t.id === started.id);
      if (Object.isUndefined(reply))
        throw new CliCommandException(Resources.liveCheckFailedCode, Resources.liveCheckReplyGone);
      if (Resources.liveCheckEndStatuses.includes(reply.status))
        return reply;
      await delayAsync(Resources.liveCheckPollMilliseconds, undefined, { signal });
    }
  }

  private static resultOf(provider: Provider, prompt: string, reply: Message, milliseconds: number): CliCommandResult {
    const textOf = (kind: DetailKind): string => reply.details.filter(t => t.kind === kind).map(t => t.text).join(Resources.wordSeparator);
    const report: JsonObject = {
      [Resources.providerField]: provider.id, [Resources.kindField]: provider.kind, [Resources.promptField]: prompt, [Resources.statusField]: reply.status,
      [Resources.textField]: textOf(DetailKind.Text), [Resources.errorField]: textOf(DetailKind.Error), [Resources.durationField]: milliseconds
    };
    if (reply.status !== MessageStatus.Completed)
      throw new CliCommandException(Resources.liveCheckFailedCode, Resources.formatLiveCheckFailed(provider, reply.status, textOf(DetailKind.Error)), report);

    return new CliCommandResult(report, Resources.formatLiveCheckPassed(provider, textOf(DetailKind.Text)));
  }
}
