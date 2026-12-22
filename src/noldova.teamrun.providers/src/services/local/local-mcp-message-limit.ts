/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { LocalResources } from "./local-resources.js";

export class LocalMcpMessageLimit {
  private readonly isStream: boolean;
  private readonly passed: () => void;
  private size: number = 0;
  private endsLine: boolean = false;

  private constructor(isStream: boolean, passed: () => void) {
    this.isStream = isStream;
    this.passed = passed;
  }

  public static limit(response: Response, passed: () => void): Response {
    const body = response.body;
    if (Object.isNull(body))
      return response;
    const limit = new LocalMcpMessageLimit(response.headers.get(LocalResources.contentTypeHeader)?.includes(LocalResources.eventStreamType) === true, passed);
    return new Response(body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({ transform: (chunk, controller) => limit.take(chunk, controller) })),
      response);
  }

  private take(chunk: Uint8Array, controller: TransformStreamDefaultController<Uint8Array>): void {
    if (this.fits(chunk)) {
      controller.enqueue(chunk);
      return;
    }
    controller.error(new Error(LocalResources.mcpMessageTooLong));
    this.passed();
  }

  private fits(chunk: Uint8Array): boolean {
    if (!this.isStream) {
      this.size += chunk.length;
      return this.size <= LocalResources.mcpMessageLimit;
    }
    for (const byte of chunk) {
      if (byte === LocalResources.carriageReturn)
        continue;
      const isBreak = byte === LocalResources.lineFeed;
      this.size = isBreak && this.endsLine ? 0 : this.size + 1;
      this.endsLine = isBreak;
      if (this.size > LocalResources.mcpMessageLimit)
        return false;
    }
    return true;
  }
}
