/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Readable } from "node:stream";

import type { ICliPart, ICliPartContext } from "@noldova/desktop.cli";

import { Resources } from "../resources.js";
import { ProvidersCommand } from "./providers-command.js";
import { AddProviderCommand } from "./add-provider-command.js";
import { ApprovalsCommand } from "./approvals-command.js";
import { CommandCaller } from "./command-caller.js";
import { AskListCommand } from "./ask-list-command.js";
import { AskCommand } from "./ask-command.js";
import { CancelCommand } from "./cancel-command.js";
import { ChatCommand } from "./chat-command.js";
import { ChatsCommand } from "./chats-command.js";
import { CheckProviderCommand } from "./check-provider-command.js";
import { ArchiveChatCommand } from "./archive-chat-command.js";
import { DeleteChatCommand } from "./delete-chat-command.js";
import { UnarchiveChatCommand } from "./unarchive-chat-command.js";
import { FlagForPersonCommand } from "./flag-for-person-command.js";
import { ForgetProjectCommand } from "./forget-project-command.js";
import { LiveCheckCommand } from "./live-check-command.js";
import { MessagesCommand } from "./messages-command.js";
import { ModelsCommand } from "./models-command.js";
import { MoveChatCommand } from "./move-chat-command.js";
import { MoveTeammatesCommand } from "./move-teammates-command.js";
import { NewChatCommand } from "./new-chat-command.js";
import { OpenFolderCommand } from "./open-folder-command.js";
import { ProjectsCommand } from "./projects-command.js";
import { ReadContentCommand } from "./read-content-command.js";
import { ReadCutCommand } from "./read-cut-command.js";
import { OwnSettingsCommand } from "./own-settings-command.js";
import { RemoveFlagCommand } from "./remove-flag-command.js";
import { RemoveProviderCommand } from "./remove-provider-command.js";
import { RenameChatCommand } from "./rename-chat-command.js";
import { RewindCommand } from "./rewind-command.js";
import { RuntimeClient } from "./runtime-client.js";
import { SearchCommand } from "./search-command.js";
import { SendCommand } from "./send-command.js";
import type { TeamRunCommand } from "./teamrun-command.js";
import { TeammatesCommand } from "./teammates-command.js";
import { TurnToken } from "./turn-token.js";

export class CliPart implements ICliPart {
  private readonly environment: Readonly<Record<string, string | undefined>>;
  private readonly input: Readable;
  private readonly platform: NodeJS.Platform;
  private readonly powerShell: boolean;
  private readonly host: Pick<NodeJS.Process, "ppid" | "kill">;

  public constructor(environment: Readonly<Record<string, string | undefined>> = process.env, input: Readable = process.stdin,
    platform: NodeJS.Platform = process.platform, host: Pick<NodeJS.Process, "ppid" | "kill"> = process) {
    this.environment = environment;
    this.input = input;
    this.platform = platform;
    this.powerShell = platform === Resources.windowsPlatform;
    this.host = host;
  }

  public async activateAsync(context: ICliPartContext): Promise<void> {
    const client = new RuntimeClient(context);
    const sender = new SendCommand(client, this.environment, this.input);
    const token = new TurnToken(this.environment);
    const commands: readonly TeamRunCommand[] = [
      new ProjectsCommand(client),
      new OpenFolderCommand(client),
      new ForgetProjectCommand(client),
      new ChatsCommand(client),
      new NewChatCommand(client),
      new RenameChatCommand(client),
      new ArchiveChatCommand(client),
      new UnarchiveChatCommand(client),
      new DeleteChatCommand(client),
      new MoveChatCommand(client),
      new SearchCommand(client),
      new MessagesCommand(client, this.powerShell),
      new ReadCutCommand(client, this.powerShell),
      new ReadContentCommand(client),
      new AskListCommand(client, Resources.askProvidersCommand),
      new AskListCommand(client, Resources.askTeammatesCommand),
      new AskCommand(client, this.input, this.host, new CommandCaller(this.platform, this.environment)),
      sender,
      new ChatCommand(client, sender, this.powerShell),
      new CancelCommand(client, this.environment),
      new RewindCommand(client),
      new ApprovalsCommand(client),
      new ProvidersCommand(client),
      new CheckProviderCommand(client),
      new AddProviderCommand(client),
      new RemoveProviderCommand(client),
      new ModelsCommand(client),
      new LiveCheckCommand(client),
      new TeammatesCommand(client),
      new MoveTeammatesCommand(client),
      new FlagForPersonCommand(client, token),
      new RemoveFlagCommand(client, token),
      new OwnSettingsCommand(client, token)
    ];
    for (const command of commands)
      context.registerCommand(command.name, command);
  }

  public async deactivateAsync(): Promise<void> {
  }
}
