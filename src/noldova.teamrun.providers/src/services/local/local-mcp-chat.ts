/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { StreamableHTTPError } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { type ITimer, type ITurnListener, SharedMcpFailure, SharedMcpFailureKind, type TurnRequest } from "@noldova/teamrun.core";

import type { AppServerClientInfo } from "../../models/app-server-client-info.js";
import { Deadline } from "../deadline.js";
import { LocalMcpConnection } from "./local-mcp-connection.js";
import { LocalMcpLaunch } from "./local-mcp-launch.js";
import { LocalMcpRetry } from "./local-mcp-retry.js";
import type { LocalMcpTool } from "./local-mcp-tool.js";
import { LocalResources } from "./local-resources.js";
import type { LocalSources } from "./local-sources.js";

export class LocalMcpChat {
  private readonly sources: LocalSources;
  private readonly clientInfo: AppServerClientInfo;
  private readonly connectTimeout: number;
  private readonly timer: ITimer;
  private readonly idle: Deadline;
  private readonly connections: Map<string, LocalMcpConnection> = new Map<string, LocalMcpConnection>();
  private readonly retries: Map<string, LocalMcpRetry> = new Map<string, LocalMcpRetry>();
  private readonly closing: AbortController = new AbortController();
  private opening: Promise<readonly SharedMcpFailure[]> = Promise.resolve([]);

  public constructor(sources: LocalSources, clientInfo: AppServerClientInfo, connectTimeout: number, timer: ITimer, idle: Deadline) {
    this.sources = sources;
    this.clientInfo = clientInfo;
    this.connectTimeout = connectTimeout;
    this.timer = timer;
    this.idle = idle;
  }

  public async openAsync(request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<readonly LocalMcpTool[]> {
    this.idle.stop();
    this.opening = this.connectInTimeAsync(request, AbortSignal.any([signal, this.closing.signal]));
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
    await Promise.all([this.dropAsync([...this.connections.values()]), this.endRetriesAsync([...this.retries.keys()])]);
  }

  private async connectInTimeAsync(request: TurnRequest, stop: AbortSignal): Promise<readonly SharedMcpFailure[]> {
    const limit = new AbortController();
    const deadline = new Deadline(this.timer, this.connectTimeout, () => limit.abort());
    deadline.start();
    try {
      return await this.connectAllAsync(request, stop, limit.signal);
    }
    finally {
      deadline.end();
    }
  }

  private async connectAllAsync(request: TurnRequest, stop: AbortSignal, limit: AbortSignal): Promise<readonly SharedMcpFailure[]> {
    const signal = AbortSignal.any([stop, limit]);
    const launches = new Map(request.sharedServers.map(t => [t.name, new LocalMcpLaunch(t, request, this.sources)]));
    await this.endRetriesAsync([...this.retries].filter(([name, retry]) => launches.get(name)?.key !== retry.key).map(([name]) => name));
    this.takeRetried();
    await Promise.all([...this.connections.values()].filter(t => t.isOpen && launches.get(t.name)?.key === t.key).map(t => t.refreshAsync(signal)));
    await this.dropAsync([...this.connections.values()].filter(t => !t.isOpen || launches.get(t.name)?.key !== t.key));
    const missing = [...launches.values()].filter(t => !this.connections.has(t.name));
    const failures = await Promise.all(missing.filter(t => !this.retries.has(t.name)).map(t => this.connectAsync(t, request, signal)));
    const silent = stop.aborted ? [] : missing.filter(t => this.retries.has(t.name) ? this.retries.get(t.name)?.hasFailed === true
      : limit.aborted && !this.connections.has(t.name));
    for (const launch of silent)
      this.retries.set(launch.name, new LocalMcpRetry(launch, this.clientInfo, this.connectTimeout, this.timer));
    return failures.filter(t => !Object.isNull(t));
  }

  private takeRetried(): void {
    for (const [name, { connection }] of this.retries) {
      if (Object.isNull(connection))
        continue;
      this.retries.delete(name);
      this.connections.set(name, connection);
    }
  }

  private async endRetriesAsync(names: readonly string[]): Promise<void> {
    const ended = names.map(t => this.retries.get(t));
    for (const name of names)
      this.retries.delete(name);
    await Promise.all(ended.map(t => t?.closeAsync()));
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
