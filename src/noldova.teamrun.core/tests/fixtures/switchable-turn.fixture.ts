/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ApprovalAsk, ITurnListener } from "@noldova/teamrun.core";
import { Assert } from "@noldova/context.testing";

import { ChangeSignal } from "./change-signal.fixture.js";
import type { CoreHost } from "./core-host.fixture.js";

export class SwitchableTurn {
  private readonly host: CoreHost;
  private readonly ending: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private open: ITurnListener | null = null;
  public readonly taken: string[] = [];
  public readonly answers: string[] = [];
  public answer: (mode: string) => Promise<boolean> = () => Promise.resolve(true);

  public constructor(host: CoreHost, asks: readonly ApprovalAsk[], offers: boolean = true) {
    this.host = host;
    host.adapter.holdTurn = async (_request, signal) => {
      const listener = host.adapter.lastListener;
      Assert.isNotNull(listener);
      this.open = listener;
      if (offers)
        listener.onModeSwitchable?.(mode => this.switchAsync(mode));
      const asked = Promise.all(asks.map(t => this.askAsync(t, signal)));
      ChangeSignal.notify();
      await Promise.race([Promise.all([asked, this.ending.promise]), SwitchableTurn.abortOf(signal)]);
    };
  }

  public get listener(): ITurnListener {
    Assert.isNotNull(this.open);
    return this.open;
  }

  public get isOpen(): boolean {
    return !Object.isNull(this.open);
  }

  public async endAsync(): Promise<void> {
    this.ending.resolve();
    await this.host.engine.waitForIdle();
  }

  public withdraw(): void {
    this.listener.onModeSwitchable?.(null);
  }

  private async askAsync(ask: ApprovalAsk, signal: AbortSignal): Promise<void> {
    this.answers.push(`${ask.providerRequestId}: ${await this.listener.onApprovalRequested(ask, signal)}`);
    ChangeSignal.notify();
  }

  private switchAsync(mode: string): Promise<boolean> {
    this.taken.push(mode);
    ChangeSignal.notify();
    return this.answer(mode);
  }

  private static abortOf(signal: AbortSignal): Promise<void> {
    return new Promise(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
  }
}
