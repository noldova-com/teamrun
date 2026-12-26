/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { CliCommandResult, type ICliCommandConsole } from "@noldova/desktop.cli";
import {
  ChatIdParams, DetailKind, EventName, Message, MessageDetailsPageParams, MessageSendOutcome, MessageSendResult, MethodName
} from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { CommandValues } from "./command-values.js";
import { ReplyPrinter } from "./reply-printer.js";
import { RuntimeClient } from "./runtime-client.js";
import type { SendCommand } from "./send-command.js";
import { TeamRunCommand } from "./teamrun-command.js";

export class ChatCommand extends TeamRunCommand {
  public readonly name: string = Resources.chatCommand;
  private readonly sender: SendCommand;
  private readonly powerShell: boolean;

  public constructor(client: RuntimeClient, sender: SendCommand, powerShell: boolean) {
    super(client);
    this.sender = sender;
    this.powerShell = powerShell;
  }

  protected async runAsync(values: CommandValues, signal: AbortSignal, console: ICliCommandConsole): Promise<CliCommandResult> {
    this.sender.writeDeprecated(values);
    const chatId = values.readText(Resources.chatIdValue);
    await this.client.requestAsync(MethodName.ChatListMembers, new ChatIdParams(chatId).toJson(), signal);
    const printer = new ReplyPrinter(console, chatId, t => this.readRestAsync(t, signal), this.powerShell);
    const hear = (payload: JsonValue): void => printer.take(Message.fromJson(payload));
    const listeners = [EventName.MessageCreated, EventName.MessageUpdated].map(t => console.onEvent(Resources.formatQualifiedName(t), hear));
    let result: CliCommandResult;
    try {
      result = await this.chatAsync(values, printer, signal, console);
    }
    catch (error) {
      if (signal.aborted)
        await this.stopAsync(chatId).catch((stop: unknown) => console.writeLine(Resources.formatStopFailed(stop)));
      throw error;
    }
    finally {
      for (const listener of listeners)
        listener[Symbol.dispose]();
    }
    if (signal.aborted)
      await this.stopAsync(chatId);
    return result;
  }

  private async chatAsync(values: CommandValues, printer: ReplyPrinter, signal: AbortSignal, console: ICliCommandConsole): Promise<CliCommandResult> {
    const results: JsonValue[] = [];
    for (;;) {
      const line = await console.askAsync(Resources.chatPrompt);
      if (Object.isNull(line) || String.isNullOrWhitespace(line))
        break;
      const params = await this.sender.paramsAsync(values, line, signal);
      const outcome = MessageSendOutcome.fromJson(await this.client.requestAsync(MethodName.MessageSend, params.toJson(), signal));
      const { result: sent, waiting } = outcome;
      if (!Object.isNull(waiting))
        console.writeLine(Resources.formatWaiting(waiting));
      if (Object.isNull(sent)) {
        results.push(outcome.toJson());
        continue;
      }
      for (const note of sent.sent.details.filter(t => t.kind === DetailKind.Note))
        console.writeLine(note.text);
      const replies = await printer.printAsync(sent.replies.map(t => t.id), signal);
      results.push(new MessageSendResult(sent.sent, replies, sent.wakeId, sent.addressedTeammateIds).toJson());
    }
    return new CliCommandResult(results, Resources.formatChatEnded(results.length));
  }

  private async readRestAsync(message: Message, signal: AbortSignal): Promise<Message> {
    let details = message.details;
    for (let read = message; read.hasEarlierDetails;) {
      const first = details.at(0);
      const params = new MessageDetailsPageParams(message.id, Object.isUndefined(first) ? null : first.sequence);
      const page = await this.client.requestAsync(MethodName.MessageDetailsPage, params.toJson(), signal);
      if (Object.isNull(page))
        break;
      read = Message.fromJson(page);
      details = [...read.details, ...details];
    }
    return message.withDetails(details);
  }

  private async stopAsync(chatId: string): Promise<void> {
    try {
      await this.client.requestAsync(MethodName.ChatCancel, new ChatIdParams(chatId).toJson(), AbortSignal.timeout(Resources.stopMilliseconds));
    }
    catch (error) {
      if (!RuntimeClient.isConflict(error))
        throw error;
    }
  }
}
