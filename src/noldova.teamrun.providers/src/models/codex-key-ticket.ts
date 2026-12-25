/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import "@noldova/context.core";
import type { ISecretWait } from "@noldova/teamrun.core";
import type { Provider } from "@noldova/teamrun.protocol";

export class CodexKeyTicket {
  public readonly provider: Provider | null;
  public readonly generation: number;
  public readonly signal: AbortSignal | null;
  public readonly wait: ISecretWait | null;

  public constructor(provider: Provider | null, generation: number, signal: AbortSignal | null = null, wait: ISecretWait | null = null) {
    this.provider = provider;
    this.generation = generation;
    this.signal = signal;
    this.wait = wait;
  }

  public get isWithdrawn(): boolean {
    return !Object.isNull(this.signal) && this.signal.aborted;
  }
}
