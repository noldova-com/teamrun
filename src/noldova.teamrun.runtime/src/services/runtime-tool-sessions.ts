/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IToolsContext, ToolSession } from "@noldova/desktop.runtime";
import type { JsonObject } from "@noldova/context.json";
import { type ITimer, type ITurnToolSession, type ITurnToolSessions, type IWindowsService, NodeTimer, type ToolCallRecord } from "@noldova/teamrun.core";
import { PanelName, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { CreatedPullRequests } from "./created-pull-requests.js";
import { RuntimeToolSession } from "./runtime-tool-session.js";
import { ServedCalls } from "./served-calls.js";

export class RuntimeToolSessions implements ITurnToolSessions {
  public readonly approvedTools: readonly string[];
  public readonly endpoint: string | null;
  private readonly tools: IToolsContext;
  private readonly windows: IWindowsService | null;
  private readonly timer: ITimer;
  private readonly calls: ServedCalls;
  private readonly pullRequests: CreatedPullRequests | null;

  public constructor(tools: IToolsContext, approvedTools: readonly string[], endpoint: string | null = null,
    windows: IWindowsService | null = null, timer: ITimer = new NodeTimer(), calls: ServedCalls = new ServedCalls(),
    pullRequests: CreatedPullRequests | null = null) {
    this.tools = tools;
    this.approvedTools = [...approvedTools];
    this.endpoint = endpoint;
    this.windows = windows;
    this.timer = timer;
    this.calls = calls;
    this.pullRequests = pullRequests;
  }

  public open(scope: string, chatId: string, teammateId: string | null, workFolder: string, projectId: string | null, agentName: string,
    record: (call: ToolCallRecord) => void, formerPageWorkspaces: readonly string[] = []): ITurnToolSession {
    const windows = this.windows;
    const pullRequests = this.pullRequests;
    const openSession = (workspace: string): ToolSession =>
      this.tools.openSession(scope, RuntimeToolSessions.bindings(chatId, workFolder, workspace, agentName));
    return new RuntimeToolSession(openSession(projectId ?? ProtocolResources.projectlessPageProfile),
      Object.isNull(windows) ? null : async signal => {
        await windows.requestAsync(PanelName.Page, chatId, true, chatId, signal);
      }, this.timer, record, this.calls, Object.isNull(pullRequests) ? null : result => void pullRequests.keepAsync(chatId, teammateId, result),
      formerPageWorkspaces.map(t => openSession(t)));
  }

  private static bindings(chatId: string, workFolder: string, workspace: string, agentName: string): JsonObject {
    return {
      [Resources.terminalFolderBinding]: workFolder,
      [Resources.terminalSharedBinding]: [],
      [Resources.terminalOwnerBinding]: `${ProtocolResources.chatTerminalOwnerPrefix}${chatId}`,
      [Resources.gitFolderBinding]: workFolder,
      [Resources.browserPageBinding]: chatId,
      [Resources.browserProfileBinding]: workspace,
      [Resources.browserAgentBinding]: agentName
    };
  }
}
