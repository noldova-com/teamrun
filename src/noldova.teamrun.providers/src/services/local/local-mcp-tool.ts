/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { CallToolResultSchema, McpError } from "@modelcontextprotocol/sdk/types.js";
import type { JsonObject } from "@noldova/context.json";

import { LocalChatTool } from "../../models/local-chat-tool.js";
import { LocalHostTool } from "../../models/local-host-tool.js";
import { LocalResources } from "./local-resources.js";

export class LocalMcpTool {
  public readonly tool: LocalChatTool;
  private readonly client: Client;
  private readonly nativeName: string;
  private readonly broken: () => void;

  public constructor(server: string, listed: unknown, client: Client, broken: () => void) {
    const { name, description, parameters } = LocalHostTool.fromJson(listed).tool;
    this.tool = new LocalChatTool(LocalResources.formatMcpTool(server, name), description, parameters);
    this.client = client;
    this.nativeName = name;
    this.broken = broken;
  }

  public get name(): string {
    return this.tool.name;
  }

  public async callAsync(input: JsonObject, signal: AbortSignal): Promise<unknown> {
    try {
      return await this.client.request({ method: LocalResources.mcpCallMethod, params: { name: this.nativeName, arguments: input } }, CallToolResultSchema,
        { signal, timeout: LocalResources.mcpCallTimeout });
    }
    catch (error) {
      if (!(error instanceof McpError))
        this.broken();
      throw error;
    }
  }
}
