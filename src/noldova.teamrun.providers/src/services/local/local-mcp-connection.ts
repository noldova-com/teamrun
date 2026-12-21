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
import { ListToolsResultSchema, ToolListChangedNotificationSchema } from "@modelcontextprotocol/sdk/types.js";

import type { AppServerClientInfo } from "../../models/app-server-client-info.js";
import type { LocalChatTool } from "../../models/local-chat-tool.js";
import { LocalHostTool } from "../../models/local-host-tool.js";
import type { LocalMcpLaunch } from "./local-mcp-launch.js";
import { LocalMcpRequest } from "./local-mcp-request.js";
import { LocalMcpTool } from "./local-mcp-tool.js";
import { LocalResources } from "./local-resources.js";
import type { LocalSavedValues } from "./local-saved-values.js";

export class LocalMcpConnection {
  public readonly name: string;
  public readonly key: string;
  private readonly saved: LocalSavedValues;
  private readonly client: Client;
  private readonly transport: Transport;
  private listed: readonly LocalMcpTool[] = [];
  private hasChangedTools: boolean = false;
  private isBroken: boolean = false;

  private constructor(launch: LocalMcpLaunch, clientInfo: AppServerClientInfo) {
    this.name = launch.name;
    this.key = launch.key;
    this.saved = launch.saved;
    this.client = new Client({ name: clientInfo.name, title: clientInfo.title, version: clientInfo.version });
    this.transport = launch.createTransport();
    this.client.setNotificationHandler(ToolListChangedNotificationSchema, () => {
      this.hasChangedTools = true;
    });
  }

  public get isOpen(): boolean {
    return !this.isBroken && !Object.isUndefined(this.client.transport);
  }

  public get tools(): readonly LocalMcpTool[] {
    return this.listed;
  }

  public static async openAsync(launch: LocalMcpLaunch, clientInfo: AppServerClientInfo, signal: AbortSignal): Promise<LocalMcpConnection> {
    const connection = new LocalMcpConnection(launch, clientInfo);
    const close = (): void => void connection.closeAsync();
    signal.addEventListener(LocalResources.abortEvent, close, { once: true });
    try {
      await LocalMcpRequest.runAsync(signal, own => connection.client.connect(connection.transport, { signal: own }));
      await connection.listAsync(signal);
      signal.throwIfAborted();
      return connection;
    }
    catch (error) {
      await connection.closeAsync();
      throw error;
    }
    finally {
      signal.removeEventListener(LocalResources.abortEvent, close);
    }
  }

  public async refreshAsync(signal: AbortSignal): Promise<void> {
    if (!this.hasChangedTools)
      return;
    try {
      await this.listAsync(signal);
    }
    catch {
      this.markBroken();
    }
  }

  public closeAsync(): Promise<void> {
    return this.transport.close();
  }

  private async listAsync(signal: AbortSignal): Promise<void> {
    this.hasChangedTools = false;
    if (Object.isUndefined(this.client.getServerCapabilities()?.tools))
      return;
    const found: LocalChatTool[] = [];
    let cursor: string | undefined;
    do {
      const params = Object.isUndefined(cursor) ? {} : { cursor };
      const page = await LocalMcpRequest.runAsync(signal, own => this.client.request({ method: LocalResources.mcpListMethod, params },
        ListToolsResultSchema, { signal: own }));
      found.push(...page.tools.map(t => LocalHostTool.fromJson(t).tool));
      cursor = page.nextCursor;
    } while (!Object.isUndefined(cursor));
    const names = LocalMcpConnection.namesOf(found);
    this.listed = found.map((t, i) => new LocalMcpTool(LocalResources.formatMcpTool(this.name, this.saved.hide(String(names[i]))), t, this.saved, this.client,
      this.markBroken.bind(this)));
  }

  private static namesOf(tools: readonly LocalChatTool[]): readonly string[] {
    const clean = tools.map(t => t.name.replace(LocalResources.mcpNamePattern, "_"));
    const taken = new Set(clean.filter((t, i) => t === tools[i]?.name));
    return clean.map((name, i) => {
      if (name === tools[i]?.name)
        return name;
      let free = name;
      for (let number = 2; taken.has(free); number += 1)
        free = LocalResources.formatMcpNumberedTool(name, number);
      taken.add(free);
      return free;
    });
  }

  private markBroken(): void {
    this.isBroken = true;
    void this.closeAsync();
  }
}
