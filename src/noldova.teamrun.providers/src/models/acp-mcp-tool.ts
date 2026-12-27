/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonReader, JsonValue } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class AcpMcpTool {
  public readonly server: string;
  public readonly tool: string;
  public readonly input: JsonValue | null;
  public readonly dispatcher: string | null;

  public constructor(server: string, tool: string, input: JsonValue | null = null, dispatcher: string | null = null) {
    ArgumentException.throwIfNullOrWhitespace(server, Resources.serverParameterName);
    ArgumentException.throwIfNullOrWhitespace(tool, Resources.toolParameterName);

    this.server = server;
    this.tool = tool;
    this.input = input;
    this.dispatcher = dispatcher;
  }

  public static of(server: JsonValue | undefined, tool: JsonValue | undefined): AcpMcpTool | null {
    return Object.isString(server) && Object.isString(tool) && !String.isNullOrWhitespace(server) && !String.isNullOrWhitespace(tool)
      ? new AcpMcpTool(server, tool) : null;
  }

  public static read(call: JsonReader, path: readonly string[], server: string, tool: string, input: string | null = null,
    dispatcher: string | null = null): AcpMcpTool | null {
    try {
      const found = path.reduce<JsonReader | null>((reader, field) => reader?.hasField(field) === true ? reader.readNullableObject(field) : null, call);
      const read = Object.isNull(found) ? null : AcpMcpTool.of(found.toJson()[server], found.toJson()[tool]);
      if (Object.isNull(found) || Object.isNull(read) || Object.isNull(input))
        return read;
      const value = found.toJson()[input];

      return new AcpMcpTool(read.server, read.tool, Object.isUndefined(value) ? {} : value, dispatcher);
    }
    catch {
      return null;
    }
  }
}
