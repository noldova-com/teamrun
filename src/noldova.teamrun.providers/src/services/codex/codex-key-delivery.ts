/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import "@noldova/context.core";
import type { IProviderApiKeys, ISecretWait } from "@noldova/teamrun.core";
import type { Provider } from "@noldova/teamrun.protocol";

import { ProviderStoppedException } from "../../exceptions/provider-stopped.exception.js";
import { SignInException } from "../../exceptions/sign-in.exception.js";
import { CodexKeyStart } from "../../models/codex-key-start.js";
import { CodexKeyTicket } from "../../models/codex-key-ticket.js";
import { Resources } from "../../resources.js";

export class CodexKeyDelivery {
  readonly #apiKeys: IProviderApiKeys | null;
  readonly #generations: Map<string, number> = new Map();
  readonly #locks: Map<string, Promise<void>> = new Map();
  #stopped: boolean = false;

  public constructor(apiKeys: IProviderApiKeys | null) {
    this.#apiKeys = apiKeys;
  }

  public static isKeyed(provider: Provider | null): boolean {
    return !Object.isNull(provider) && Object.isNull(provider.serverAddress) && !Object.isNull(provider.apiKeyId);
  }

  public ticketOf(provider: Provider | null, signal: AbortSignal | null = null, wait: ISecretWait | null = null): CodexKeyTicket {
    return new CodexKeyTicket(provider, this.generationOf(provider), signal, CodexKeyDelivery.isKeyed(provider) ? wait : null);
  }

  public startOf(ticket: CodexKeyTicket, provider: Provider | null, isTrial: boolean = false): CodexKeyStart {
    return new CodexKeyStart(ticket, provider, CodexKeyDelivery.isKeyed(provider), isTrial);
  }

  public check(ticket: CodexKeyTicket): void {
    const barred = this.barredOf(ticket.provider, ticket.generation);
    if (!Object.isNull(barred))
      throw barred;
  }

  public checkStart(start: CodexKeyStart): void {
    const barred = this.barredOf(start.provider, start.generation);
    if (!Object.isNull(barred))
      throw barred;
    if (start.isEnded || (start.isKeyed && !start.isWanted))
      throw new ProviderStoppedException(Resources.codexStartWithdrawn);
  }

  public async readAsync(start: CodexKeyStart): Promise<void> {
    const provider = start.provider;
    if (!start.isKeyed || Object.isNull(provider))
      return;
    await start.followAsync(this.lockedAsync(provider.id, async () => {
      this.checkStart(start);
      await this.readCurrentAsync(provider);
      this.checkStart(start);
    }));
  }

  public async handOverAsync(start: CodexKeyStart, send: (key: string) => Promise<unknown>): Promise<void> {
    const provider = start.provider;
    if (!start.isKeyed || Object.isNull(provider))
      throw new SignInException(Resources.codexKeyUnreadable);
    const sent: Promise<unknown>[] = [];
    await start.followAsync(this.lockedAsync(provider.id, async () => {
      this.checkStart(start);
      const key = await this.readCurrentAsync(provider);
      this.checkStart(start);
      sent.push(send(key));
    }));
    await Promise.all(sent);
  }

  public release(provider: Provider): void {
    this.#generations.set(provider.id, this.generationOf(provider) + 1);
  }

  public async stopAsync(): Promise<void> {
    this.#stopped = true;
    await Promise.all([...this.#locks.values()]);
  }

  private generationOf(provider: Provider | null): number {
    const generation = Object.isNull(provider) ? undefined : this.#generations.get(provider.id);
    return Object.isUndefined(generation) ? 0 : generation;
  }

  private barredOf(provider: Provider | null, generation: number): ProviderStoppedException | null {
    if (this.#stopped)
      return new ProviderStoppedException(Resources.codexShutDown);
    if (!Object.isNull(provider) && CodexKeyDelivery.isKeyed(provider) && !provider.enabled)
      return new ProviderStoppedException(Resources.codexProviderDisabled);
    return this.generationOf(provider) === generation ? null : new ProviderStoppedException(Resources.codexProviderReleased);
  }

  private async readCurrentAsync(provider: Provider): Promise<string> {
    if (Object.isNull(this.#apiKeys))
      throw new SignInException(Resources.codexKeyUnreadable);
    let key: string | null;
    try {
      key = await this.#apiKeys.readCurrentAsync(provider);
    }
    catch {
      throw new SignInException(Resources.codexKeyUnreadable);
    }
    if (Object.isNull(key))
      throw new ProviderStoppedException(Resources.codexProviderReleased);
    if (String.isNullOrWhitespace(key))
      throw new SignInException(Resources.codexKeyUnreadable);
    return key;
  }

  private async lockedAsync(id: string, work: () => Promise<void>): Promise<void> {
    const current = this.#locks.get(id);
    const previous = Object.isUndefined(current) ? Promise.resolve() : current;
    const done = Promise.withResolvers<void>();
    const held = previous.then(() => done.promise);
    this.#locks.set(id, held);
    await previous;
    try {
      await work();
    }
    finally {
      done.resolve();
      if (this.#locks.get(id) === held)
        this.#locks.delete(id);
    }
  }
}
