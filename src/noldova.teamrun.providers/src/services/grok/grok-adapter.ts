/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { tmpdir } from "node:os";
import { join } from "node:path";

import { type ILog, type IProviderKindInstallation, type ITimer, NodeTimer } from "@noldova/teamrun.core";

import type { IProcessStarter } from "../../interfaces/i-process-starter.js";
import type { IProcessTree } from "../../interfaces/i-process-tree.js";
import type { AppServerClientInfo } from "../../models/app-server-client-info.js";
import { CommandSource } from "../../models/command-source.js";
import type { ProcessCommand } from "../../models/process-command.js";
import type { ProviderTimings } from "../../models/provider-timings.js";
import { Resources } from "../../resources.js";
import { AcpAdapter } from "../acp/acp-adapter.js";
import { GrokAgent } from "./grok-agent.js";
import { GrokHome } from "./grok-home.js";
import { GrokImageReader } from "./grok-image.reader.js";

export class GrokAdapter extends AcpAdapter {
  public readonly installation?: IProviderKindInstallation;

  public constructor(command: ProcessCommand | null, environment: NodeJS.ProcessEnv, formerProfileDirectory: string, clientInfo: AppServerClientInfo,
    starter: IProcessStarter, timings: ProviderTimings, timer: ITimer = new NodeTimer(),
    processTree?: IProcessTree,
    locate: () => ProcessCommand | null = CommandSource.none, log: ILog | null = null, installation: IProviderKindInstallation | null = null,
    idleTimer: ITimer = new NodeTimer(), launchDirectory: string = join(tmpdir(), Resources.providerLaunchFolderName)) {
    const home = new GrokHome(environment, formerProfileDirectory);
    super(new GrokAgent(command, environment, formerProfileDirectory, locate, home, undefined, launchDirectory), clientInfo, starter, timings, timer,
      new GrokImageReader(home, log), log, processTree, idleTimer);
    if (!Object.isNull(installation))
      this.installation = installation;
  }
}
