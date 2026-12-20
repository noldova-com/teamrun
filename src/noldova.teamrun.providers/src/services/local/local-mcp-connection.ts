/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import { ListToolsResultSchema } from "@modelcontextprotocol/sdk/types.js";

import type { AppServerClientInfo } from "../../models/app-server-client-info.js";
import type { LocalMcpLaunch } from "./local-mcp-launch.js";
import { LocalMcpTool } from "./local-mcp-tool.js";
import { LocalResources } from "./local-resources.js";

export class LocalMcpConnection {
  public readonly name: string;
  public readonly key: string;
  private readonly client: Client;
  private readonly transport: Transport;
  private readonly listed: LocalMcpTool[] = [];
  private isBroken: boolean = false;

  private constructor(launch: LocalMcpLaunch, clientInfo: AppServerClientInfo) {
    this.name = launch.name;
    this.key = launch.key;
    this.client = new Client({ name: clientInfo.name, title: clientInfo.title, version: clientInfo.version });
    this.transport = launch.createTransport();
  }

  public get isOpen(): boolean {
    return !this.isBroken && !Object.isUndefined(this.client.transport);
  }

  public get tools(): readonly LocalMcpTool[] {
    return this.listed;
  }

  public static async openAsync(launch: LocalMcpLaunch, clientInfo: AppServerClientInfo, signal: AbortSignal): Promise<LocalMcpConnection> {
    const connection = new LocalMcpConnection(launch, clientInfo);
    try {
      await connection.client.connect(connection.transport, { signal });
      await connection.listAsync(signal);
      return connection;
    }
    catch (error) {
      await connection.closeAsync();
      throw error;
    }
  }

  public closeAsync(): Promise<void> {
    return this.transport.close();
  }

  private async listAsync(signal: AbortSignal): Promise<void> {
    if (Object.isUndefined(this.client.getServerCapabilities()?.tools))
      return;
    let cursor: string | undefined;
    do {
      const page = await this.client.request({ method: LocalResources.mcpListMethod, params: Object.isUndefined(cursor) ? {} : { cursor } },
        ListToolsResultSchema, { signal });
      this.listed.push(...page.tools.map(t => new LocalMcpTool(this.name, t, this.client, this.markBroken.bind(this))));
      cursor = page.nextCursor;
    } while (!Object.isUndefined(cursor));
  }

  private markBroken(): void {
    this.isBroken = true;
  }
}
