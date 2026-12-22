/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { CallToolResultSchema, ErrorCode, McpError } from "@modelcontextprotocol/sdk/types.js";
import type { JsonObject } from "@noldova/context.json";

import { LocalChatTool } from "../../models/local-chat-tool.js";
import { LocalMcpParameters } from "./local-mcp-parameters.js";
import { LocalMcpRequest } from "./local-mcp-request.js";
import { LocalResources } from "./local-resources.js";
import type { LocalSavedValues } from "./local-saved-values.js";

export class LocalMcpTool {
  public readonly tool: LocalChatTool;
  public readonly saved: LocalSavedValues;
  private readonly parameters: LocalMcpParameters;
  private readonly client: Client;
  private readonly nativeName: string;
  private readonly broken: () => void;

  public constructor(offeredName: string, listed: LocalChatTool, saved: LocalSavedValues, client: Client, broken: () => void) {
    this.parameters = new LocalMcpParameters(listed.parameters, saved);
    this.tool = new LocalChatTool(offeredName, saved.hide(listed.description), this.parameters.schema);
    this.saved = saved;
    this.client = client;
    this.nativeName = listed.name;
    this.broken = broken;
  }

  public get name(): string {
    return this.tool.name;
  }

  public async callAsync(input: JsonObject, signal: AbortSignal): Promise<unknown> {
    try {
      const params = { name: this.nativeName, arguments: this.parameters.nativeInputOf(input) };
      return await LocalMcpRequest.runAsync(signal, own => this.client.request({ method: LocalResources.mcpCallMethod, params }, CallToolResultSchema,
        { signal: own, timeout: LocalResources.mcpCallTimeout }));
    }
    catch (error) {
      if (signal.aborted || !(error instanceof McpError) || error.code === Number(ErrorCode.RequestTimeout))
        this.broken();
      throw error;
    }
  }
}
