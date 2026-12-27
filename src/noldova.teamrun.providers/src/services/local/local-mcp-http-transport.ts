/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";

import "@noldova/context.core";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { JSONRPCMessage } from "@modelcontextprotocol/sdk/types.js";

import { LocalHttpRequest } from "./local-http-request.js";
import { LocalMcpMessageLimit } from "./local-mcp-message-limit.js";
import { LocalResources } from "./local-resources.js";

export class LocalMcpHttpTransport implements Transport {
  private readonly inner: StreamableHTTPClientTransport;
  private readonly ending: AbortController = new AbortController();
  private cancelling: Promise<void> = Promise.resolve();
  private closing: Promise<void> | null = null;

  public onclose?: () => void;
  public onmessage?: <T extends JSONRPCMessage>(message: T) => void;

  public constructor(url: string, headers: Readonly<Record<string, string>>) {
    this.inner = new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers }, fetch: (address, init) => this.fetchAsync(address, init) });
    this.inner.onmessage = message => this.onmessage?.(message);
    this.inner.onclose = () => this.onclose?.();
  }

  public start(): Promise<void> {
    return this.inner.start();
  }

  public send(message: JSONRPCMessage): Promise<void> {
    const sending = this.inner.send(message);
    if ("method" in message && message.method === LocalResources.mcpCancelledMethod)
      this.cancelling = sending.catch(LocalMcpHttpTransport.ignore);
    return sending;
  }

  public setProtocolVersion(version: string): void {
    this.inner.setProtocolVersion(version);
  }

  public close(): Promise<void> {
    this.closing ??= this.closeAsync();
    return this.closing;
  }

  private async closeAsync(): Promise<void> {
    this.ending.abort();
    await Promise.race([Promise.all([this.cancelling, this.inner.terminateSession().catch(LocalMcpHttpTransport.ignore)]),
      once(AbortSignal.timeout(LocalResources.mcpCloseGrace), LocalResources.abortEvent)]);
    await this.inner.close();
  }

  private async fetchAsync(address: string | URL, init?: RequestInit): Promise<Response> {
    const { method, headers, body, signal } = { ...init };
    const goesOn = method === LocalResources.deleteMethod || String(body).includes(LocalResources.mcpCancelledMethod);
    const signals = [signal, goesOn ? null : this.ending.signal].filter(t => !Object.isNull(t) && !Object.isUndefined(t));
    return LocalMcpMessageLimit.limit(await LocalHttpRequest.sendAsync(address, String(method), headers, Object.isString(body) ? body : null, AbortSignal.any(signals)),
      () => void this.close());
  }

  private static ignore(): void {
    return;
  }
}
