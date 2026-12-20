/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { StreamableHTTPError } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { type ITurnListener, SharedMcpFailure, SharedMcpFailureKind, type TurnRequest } from "@noldova/teamrun.core";

import type { AppServerClientInfo } from "../../models/app-server-client-info.js";
import type { Deadline } from "../deadline.js";
import { LocalMcpConnection } from "./local-mcp-connection.js";
import { LocalMcpLaunch } from "./local-mcp-launch.js";
import type { LocalMcpTool } from "./local-mcp-tool.js";
import { LocalResources } from "./local-resources.js";
import type { LocalSources } from "./local-sources.js";

export class LocalMcpChat {
  private readonly sources: LocalSources;
  private readonly clientInfo: AppServerClientInfo;
  private readonly connectTimeout: number;
  private readonly idle: Deadline;
  private readonly connections: Map<string, LocalMcpConnection> = new Map<string, LocalMcpConnection>();
  private readonly closing: AbortController = new AbortController();
  private opening: Promise<readonly SharedMcpFailure[]> = Promise.resolve([]);

  public constructor(sources: LocalSources, clientInfo: AppServerClientInfo, connectTimeout: number, idle: Deadline) {
    this.sources = sources;
    this.clientInfo = clientInfo;
    this.connectTimeout = connectTimeout;
    this.idle = idle;
  }

  public async openAsync(request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<readonly LocalMcpTool[]> {
    this.idle.stop();
    this.opening = this.connectAllAsync(request, AbortSignal.any([signal, this.closing.signal, AbortSignal.timeout(this.connectTimeout)]));
    const failures = await this.opening;
    signal.throwIfAborted();
    for (const failure of failures)
      await listener.onSharedServerFailedAsync(failure);
    return request.sharedServers.flatMap(t => this.connections.get(t.name)?.tools ?? []);
  }

  public rest(): void {
    this.idle.start();
  }

  public async closeAsync(): Promise<void> {
    this.idle.end();
    this.closing.abort();
    await this.opening;
    await this.dropAsync([...this.connections.values()]);
  }

  private async connectAllAsync(request: TurnRequest, signal: AbortSignal): Promise<readonly SharedMcpFailure[]> {
    const launches = new Map(request.sharedServers.map(t => [t.name, new LocalMcpLaunch(t, request, this.sources)]));
    await this.dropAsync([...this.connections.values()].filter(t => !t.isOpen || launches.get(t.name)?.key !== t.key));
    const missing = [...launches.values()].filter(t => !this.connections.has(t.name));
    return (await Promise.all(missing.map(t => this.connectAsync(t, request, signal)))).filter(t => !Object.isNull(t));
  }

  private async connectAsync(launch: LocalMcpLaunch, request: TurnRequest, signal: AbortSignal): Promise<SharedMcpFailure | null> {
    try {
      this.connections.set(launch.name, await LocalMcpConnection.openAsync(launch, this.clientInfo, signal));
      return null;
    }
    catch (error) {
      const provider = request.provider;
      const isSignIn = error instanceof StreamableHTTPError && error.code === LocalResources.unauthorizedStatus;
      return new SharedMcpFailure(Object.isNull(provider) ? LocalResources.kindId : provider.id,
        Object.isNull(provider) ? LocalResources.displayName : provider.label, launch.name,
        isSignIn ? SharedMcpFailureKind.SignIn : SharedMcpFailureKind.Connection);
    }
  }

  private async dropAsync(connections: readonly LocalMcpConnection[]): Promise<void> {
    for (const connection of connections)
      this.connections.delete(connection.name);
    await Promise.all(connections.map(t => t.closeAsync()));
  }
}
