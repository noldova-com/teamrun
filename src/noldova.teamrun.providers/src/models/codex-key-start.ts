/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import "@noldova/context.core";
import type { Provider } from "@noldova/teamrun.protocol";

import type { AppServerClient } from "../services/codex/app-server-client.js";
import type { CodexKeyTicket } from "./codex-key-ticket.js";

export class CodexKeyStart {
  public readonly provider: Provider | null;
  public readonly generation: number;
  public readonly isKeyed: boolean;
  public readonly isTrial: boolean;
  readonly #tickets: CodexKeyTicket[];
  readonly #clients: AppServerClient[] = [];
  #reading: Promise<void> | null = null;
  #ended: boolean = false;

  public constructor(ticket: CodexKeyTicket, provider: Provider | null, isKeyed: boolean, isTrial: boolean = false) {
    this.provider = provider;
    this.generation = ticket.generation;
    this.isKeyed = isKeyed;
    this.isTrial = isTrial;
    this.#tickets = [ticket];
  }

  public get isWanted(): boolean {
    return this.#tickets.some(t => !t.isWithdrawn);
  }

  public get clients(): readonly AppServerClient[] {
    return this.#clients;
  }

  public get hasAllExited(): boolean {
    return this.#clients.every(t => t.hasExited);
  }

  public get isEnded(): boolean {
    return this.#ended;
  }

  public join(ticket: CodexKeyTicket): void {
    this.#tickets.push(ticket);
    if (!Object.isNull(this.#reading))
      ticket.wait?.watch(this.#reading);
  }

  public async followAsync(reading: Promise<void>): Promise<void> {
    this.#reading = reading;
    for (const ticket of this.#tickets)
      ticket.wait?.watch(reading);
    try {
      await reading;
    }
    finally {
      this.#reading = null;
    }
  }

  public add(client: AppServerClient): void {
    this.#clients.push(client);
  }

  public async waitForExitAsync(): Promise<void> {
    await Promise.all(this.#clients.filter(t => !t.hasExited).map(t => t.waitForExit()));
  }

  public end(): void {
    this.#ended = true;
  }
}
