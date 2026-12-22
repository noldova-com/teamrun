/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ITimer } from "@noldova/teamrun.core";

import type { AppServerClientInfo } from "../../models/app-server-client-info.js";
import { Deadline } from "../deadline.js";
import { LocalMcpConnection } from "./local-mcp-connection.js";
import type { LocalMcpLaunch } from "./local-mcp-launch.js";

export class LocalMcpRetry {
  public readonly key: string;
  private readonly stop: AbortController = new AbortController();
  private readonly limit: Deadline;
  private readonly ending: Promise<void>;
  private hasEnded: boolean = false;
  private opened: LocalMcpConnection | null = null;

  public constructor(launch: LocalMcpLaunch, clientInfo: AppServerClientInfo, connectTimeout: number, timer: ITimer) {
    this.key = launch.key;
    this.limit = new Deadline(timer, connectTimeout, () => this.stop.abort());
    this.limit.start();
    this.ending = this.openAsync(launch, clientInfo, this.stop.signal);
  }

  public get hasFailed(): boolean {
    return this.hasEnded && Object.isNull(this.opened);
  }

  public get connection(): LocalMcpConnection | null {
    return this.opened;
  }

  public async closeAsync(): Promise<void> {
    this.stop.abort();
    await this.ending;
    await this.opened?.closeAsync();
  }

  private async openAsync(launch: LocalMcpLaunch, clientInfo: AppServerClientInfo, signal: AbortSignal): Promise<void> {
    this.opened = await LocalMcpConnection.openAsync(launch, clientInfo, signal).catch(() => null);
    this.limit.end();
    this.hasEnded = true;
  }
}
