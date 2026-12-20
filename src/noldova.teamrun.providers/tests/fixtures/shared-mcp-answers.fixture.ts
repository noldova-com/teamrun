/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type JsonObject, JsonReader } from "@noldova/context.json";

export class SharedMcpAnswers {
  public static readonly PICTURE: string = "iVBORw0KGgo=";
  private count: number = 0;

  public answer(message: JsonReader): JsonObject | null {
    switch (message.readString("method")) {
      case "initialize":
        return { protocolVersion: message.readObject("params").readString("protocolVersion"), capabilities: { tools: {} },
          serverInfo: { name: "fixture", version: "1.0.0" } };
      case "tools/list":
        return message.readObject("params").hasField("cursor") ? { tools: ["picture", "shape", "hang", "die"].map(t => SharedMcpAnswers.tool(t)) }
          : { tools: ["count", "tell.name"].map(t => SharedMcpAnswers.tool(t)), nextCursor: "2" };
      default:
        return this.call(message.readObject("params"));
    }
  }

  private call(params: JsonReader): JsonObject | null {
    switch (params.readString("name")) {
      case "count":
        this.count += 1;
        return { content: [{ type: "text", text: `count ${String(this.count)}` }] };
      case "tell.name":
        return { content: [{ type: "text", text: `variables ${Object.keys(process.env).sort().join(" ")}; key ${String(process.env["SHARED_KEY"])}; `
          + `name ${params.readObject("arguments").readString("name")}` }] };
      case "picture":
        return { content: [{ type: "image", data: SharedMcpAnswers.PICTURE, mimeType: "image/png" }] };
      case "shape":
        return { content: [], structuredContent: { sides: 3 } };
      default:
        return null;
    }
  }

  private static tool(name: string): JsonObject {
    return { name, description: `Does ${name}.`, inputSchema: { type: "object", properties: { name: { type: "string" } } } };
  }
}
