/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ITimer, ITurnListener, TurnRequest } from "@noldova/teamrun.core";

import type { AppServerClientInfo } from "../../models/app-server-client-info.js";
import { Deadline } from "../deadline.js";
import { LocalMcpChat } from "./local-mcp-chat.js";
import type { LocalMcpTool } from "./local-mcp-tool.js";
import type { LocalSources } from "./local-sources.js";

export class LocalMcpServers {
  private readonly sources: LocalSources;
  private readonly clientInfo: AppServerClientInfo;
  private readonly connectTimeout: number;
  private readonly timer: ITimer;
  private readonly idleLimit: number;
  private readonly chats: Map<string, LocalMcpChat> = new Map<string, LocalMcpChat>();

  public constructor(sources: LocalSources, clientInfo: AppServerClientInfo, connectTimeout: number, timer: ITimer, idleLimit: number) {
    this.sources = sources;
    this.clientInfo = clientInfo;
    this.connectTimeout = connectTimeout;
    this.timer = timer;
    this.idleLimit = idleLimit;
  }

  public async openAsync(sessionId: string, request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<readonly LocalMcpTool[]> {
    const kept = this.chats.get(sessionId);
    if (Object.isUndefined(kept) && (request.isolated || request.sharedServers.length === 0))
      return [];
    const chat = kept ?? new LocalMcpChat(this.sources, this.clientInfo, this.connectTimeout, this.timer,
      new Deadline(this.timer, this.idleLimit, () => void this.closeAsync([sessionId])));
    this.chats.set(sessionId, chat);
    return await chat.openAsync(request, listener, signal);
  }

  public rest(sessionId: string): void {
    this.chats.get(sessionId)?.rest();
  }

  public async closeAsync(sessionIds: readonly string[]): Promise<void> {
    const closing = sessionIds.map(t => this.chats.get(t)).filter(t => !Object.isUndefined(t));
    for (const sessionId of sessionIds)
      this.chats.delete(sessionId);
    await Promise.all(closing.map(t => t.closeAsync()));
  }

  public closeAllAsync(): Promise<void> {
    return this.closeAsync([...this.chats.keys()]);
  }
}
