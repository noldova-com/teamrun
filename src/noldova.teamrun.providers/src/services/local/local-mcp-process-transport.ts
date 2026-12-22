/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";

import "@noldova/context.core";
import { ReadBuffer, serializeMessage } from "@modelcontextprotocol/sdk/shared/stdio.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { JSONRPCMessage } from "@modelcontextprotocol/sdk/types.js";

import { Resources } from "../../resources.js";
import type { StartedProcess } from "../process/started-process.js";
import { LocalResources } from "./local-resources.js";

export class LocalMcpProcessTransport implements Transport {
  private readonly child: StartedProcess;
  private readonly buffer: ReadBuffer = new ReadBuffer({ maxBufferSize: LocalResources.mcpMessageLimit });
  private closing: Promise<void> | null = null;
  private hasEnded: boolean = false;

  public onclose?: () => void;
  public onmessage?: <T extends JSONRPCMessage>(message: T) => void;

  public constructor(child: StartedProcess) {
    this.child = child;
    child.stderr.resume();
    child.stdout.on(Resources.dataEvent, (chunk: Buffer) => this.read(chunk));
    child.on(Resources.errorEvent, () => this.end());
    child.once(Resources.exitEvent, () => this.end());
  }

  public async start(): Promise<void> {
    await once(this.child, Resources.spawnEvent);
  }

  public send(message: JSONRPCMessage): Promise<void> {
    if (Object.isNull(this.closing))
      this.child.stdin.write(serializeMessage(message));
    return Promise.resolve();
  }

  public close(): Promise<void> {
    this.closing ??= this.closeAsync();
    return this.closing;
  }

  private async closeAsync(): Promise<void> {
    this.child.stdin.end();
    await this.endedAsync();
    if (this.hasEnded)
      return;
    await this.child.stopAsync().catch(LocalMcpProcessTransport.ignore);
    await this.endedAsync();
  }

  private async endedAsync(): Promise<void> {
    if (!this.hasEnded)
      await once(this.child, Resources.exitEvent, { signal: AbortSignal.timeout(LocalResources.mcpCloseGrace) }).catch(LocalMcpProcessTransport.ignore);
  }

  private end(): void {
    if (this.hasEnded)
      return;
    this.hasEnded = true;
    this.onclose?.();
  }

  private read(chunk: Buffer): void {
    if (!Object.isNull(this.closing))
      return;
    try {
      this.buffer.append(chunk);
    }
    catch {
      void this.close();
      return;
    }
    for (let message = this.next(); !Object.isNull(message); message = this.next())
      this.onmessage?.(message);
  }

  private next(): JSONRPCMessage | null {
    for (;;) {
      try {
        return this.buffer.readMessage();
      }
      catch {
        continue;
      }
    }
  }

  private static ignore(): void {
    return;
  }
}
