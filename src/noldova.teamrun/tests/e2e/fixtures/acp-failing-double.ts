/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createInterface } from "node:readline";
import { JsonReader } from "@noldova/context.json";

const SESSION: string = "failing-session";

const write = (message: object): void => {
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
};

createInterface({ input: process.stdin }).on("line", line => {
  const message = JsonReader.parse(line);
  if (!message.hasField("method") || !message.hasField("id"))
    return;
  const id = message.readInteger("id");
  const method = message.readString("method");
  if (method === "initialize")
    write({ id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, promptCapabilities: {}, mcpCapabilities: { http: true, sse: false } },
      authMethods: [], agentInfo: { name: "Failing double", version: "1.0.0" } } });
  else if (method === "session/new")
    write({ id, result: { sessionId: SESSION } });
  else if (method === "session/load")
    write({ id, result: {} });
  else if (method === "session/prompt")
    write({ id, error: { code: -32603, message: "Internal error", data: { message: "API error (status 500): the model's server is unavailable" } } });
  else
    write({ id, error: { code: -32601, message: "Method not found" } });
});
