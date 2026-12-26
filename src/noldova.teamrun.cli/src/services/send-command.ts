/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Readable, Writable } from "node:stream";
import { text as readText } from "node:stream/consumers";
import type { ReadStream } from "node:tty";

import { CliCommandResult, UsageException } from "@noldova/desktop.cli";
import { MentionResolver, MessageSendOutcome, MessageSendParams, MethodName, SenderEnvironment, TeammateMention } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { CommandValues } from "./command-values.js";
import { RuntimeClient } from "./runtime-client.js";
import { TeamRunCommand } from "./teamrun-command.js";

export class SendCommand extends TeamRunCommand {
  public readonly name: string = Resources.sendCommand;
  private readonly environment: Readonly<Record<string, string | undefined>>;
  private readonly input: Readable;
  private readonly errorOutput: Writable;

  public constructor(client: RuntimeClient, environment: Readonly<Record<string, string | undefined>>, input: Readable, errorOutput: Writable) {
    super(client);
    this.environment = environment;
    this.input = input;
    this.errorOutput = errorOutput;
  }

  protected async runAsync(values: CommandValues, signal: AbortSignal): Promise<CliCommandResult> {
    this.writeDeprecated(values);
    const words = values.readWords(Resources.textValue);
    const text = words === Resources.inputArgument ? await this.readInputAsync() : words;
    const params = await this.paramsAsync(values, text, signal);
    const outcome = MessageSendOutcome.fromJson(await this.client.requestAsync(MethodName.MessageSend, params.toJson(), signal));
    return new CliCommandResult(outcome.toJson(), Resources.formatOutcome(outcome));
  }

  public writeDeprecated(values: CommandValues): void {
    for (const name of Resources.deprecatedValues.filter(t => !Object.isNull(values.readOptionalText(t))))
      this.errorOutput.write(Resources.formatDeprecatedOption(name));
  }

  public async paramsAsync(values: CommandValues, text: string, signal: AbortSignal): Promise<MessageSendParams> {
    if (Resources.retiredReplyValues.some(t => !Object.isNull(values.readOptionalText(t))))
      throw new UsageException(Resources.replyValuesRetired);
    const token = SenderEnvironment.read(this.environment);
    const teammates = await this.client.listTeammatesAsync(signal);
    const available = teammates.map(t => new TeammateMention(t.id, t.name));
    const mentioned = (Object.isNull(token) ? MentionResolver.resolve(text, available) : MentionResolver.resolveTeammateText(text, available)).map(t => t.teammateId);
    const responder = values.readOptionalText(Resources.teammateValue);
    const responderId = Object.isNull(responder) ? null : RuntimeClient.findTeammate(teammates, responder).id;
    return new MessageSendParams(values.readText(Resources.chatIdValue), text, null, null, [], mentioned, responderId, token);
  }

  private async readInputAsync(): Promise<string> {
    if ((this.input as Partial<ReadStream>).isTTY === true)
      throw new UsageException(Resources.terminalInput);
    const text = (await readText(this.input)).replace(Resources.byteOrderMarkPattern, String.empty)
      .replaceAll(Resources.windowsLineSeparator, Resources.lineSeparator).replace(Resources.finalLineSeparatorPattern, String.empty);
    if (text.length === 0)
      throw new UsageException(Resources.emptyInput);

    return text;
  }
}
