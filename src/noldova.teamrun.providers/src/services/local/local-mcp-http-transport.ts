/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";

import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { JSONRPCMessage } from "@modelcontextprotocol/sdk/types.js";

import { LocalResources } from "./local-resources.js";

export class LocalMcpHttpTransport implements Transport {
  private readonly inner: StreamableHTTPClientTransport;
  private closing: Promise<void> | null = null;

  public onclose?: () => void;
  public onmessage?: <T extends JSONRPCMessage>(message: T) => void;

  public constructor(url: string, headers: Readonly<Record<string, string>>) {
    this.inner = new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } });
    this.inner.onmessage = message => this.onmessage?.(message);
    this.inner.onclose = () => this.onclose?.();
  }

  public start(): Promise<void> {
    return this.inner.start();
  }

  public send(message: JSONRPCMessage): Promise<void> {
    return this.inner.send(message);
  }

  public setProtocolVersion(version: string): void {
    this.inner.setProtocolVersion(version);
  }

  public close(): Promise<void> {
    this.closing ??= this.closeAsync();
    return this.closing;
  }

  private async closeAsync(): Promise<void> {
    await Promise.race([this.inner.terminateSession().catch(LocalMcpHttpTransport.ignore),
      once(AbortSignal.timeout(LocalResources.mcpCloseGrace), LocalResources.abortEvent)]);
    await this.inner.close();
  }

  private static ignore(): void {
    return;
  }
}
