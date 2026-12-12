/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import "@noldova/context.core";
import type { Provider } from "@noldova/teamrun.protocol";

import type { CodexKeyTicket } from "./codex-key-ticket.js";

export class CodexKeyStart {
  public readonly provider: Provider | null;
  public readonly generation: number;
  public readonly isKeyed: boolean;
  readonly #tickets: CodexKeyTicket[];
  #key: string | null = null;

  public constructor(ticket: CodexKeyTicket, provider: Provider | null, isKeyed: boolean) {
    this.provider = provider;
    this.generation = ticket.generation;
    this.isKeyed = isKeyed;
    this.#tickets = [ticket];
  }

  public get isWanted(): boolean {
    return this.#tickets.some(t => !t.isWithdrawn);
  }

  public get key(): string | null {
    return this.#key;
  }

  public join(ticket: CodexKeyTicket): void {
    this.#tickets.push(ticket);
  }

  public keep(key: string): void {
    this.#key = key;
  }

  public forget(): void {
    this.#key = null;
  }
}
