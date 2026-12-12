/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import "@noldova/context.core";
import type { Provider } from "@noldova/teamrun.protocol";

export class CodexKeyTicket {
  public readonly provider: Provider | null;
  public readonly generation: number;
  public readonly signal: AbortSignal | null;

  public constructor(provider: Provider | null, generation: number, signal: AbortSignal | null = null) {
    this.provider = provider;
    this.generation = generation;
    this.signal = signal;
  }

  public get isWithdrawn(): boolean {
    return !Object.isNull(this.signal) && this.signal.aborted;
  }
}
