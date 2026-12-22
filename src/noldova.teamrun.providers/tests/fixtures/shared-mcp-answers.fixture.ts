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
  public static readonly CLIENT_ONLY: string = "for-the-client-only";
  public readonly extraTools: JsonObject[] = [];
  public readonly results: JsonObject[] = [];
  public readonly calls: string[] = [];
  private count: number = 0;
  private grown: string | null = null;

  public answer(message: JsonReader): JsonObject | null {
    switch (message.readString("method")) {
      case "initialize":
        return { protocolVersion: message.readObject("params").readString("protocolVersion"), capabilities: { tools: {} },
          serverInfo: { name: "fixture", version: "1.0.0" } };
      case "tools/list":
        if (this.grown === "badly")
          return { tools: "none" };
        return message.readObject("params").hasField("cursor")
          ? { tools: ["picture", "shape", "hang", "die", "say.hi", "say_hi", "grow", ...this.grown === null ? [] : ["grown"]].map(t => SharedMcpAnswers.tool(t)).concat(this.extraTools) }
          : { tools: ["count", "tell.name"].map(t => SharedMcpAnswers.tool(t)), nextCursor: "2" };
      default:
        return this.call(message.readObject("params"));
    }
  }

  private call(params: JsonReader): JsonObject | null {
    this.calls.push(JSON.stringify([params.readString("name"), params.readValue("arguments")]));
    const prepared = this.results.shift();
    if (prepared !== undefined)
      return prepared;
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
        return { content: [], structuredContent: { sides: 3, key: String(process.env["SHARED_KEY"]) }, _meta: { mark: SharedMcpAnswers.CLIENT_ONLY } };
      case "say.hi":
      case "say_hi":
        return { content: [{ type: "text", text: `called ${params.readString("name")}` }] };
      case "grow":
        this.grown = params.readObject("arguments").readString("name");
        return { content: [{ type: "text", text: "grown" }] };
      default:
        return null;
    }
  }

  private static tool(name: string): JsonObject {
    return { name, description: `Does ${name} with ${String(process.env["SHARED_KEY"])}.`,
      inputSchema: { type: "object", properties: { name: { type: "string", examples: [String(process.env["SHARED_KEY"])] } }, required: [],
        additionalProperties: false } };
  }
}
