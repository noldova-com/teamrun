/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ServiceException } from "@noldova/teamrun.services";
import { ErrorCode, type Message } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class SavingSend {
  public readonly chatId: string;
  private readonly onTakenBack: () => void;
  private readonly takenBack: PromiseWithResolvers<never> = Promise.withResolvers<never>();
  private isOver: boolean = false;

  public replies: readonly Message[] = [];

  public constructor(chatId: string, onTakenBack: () => void) {
    this.chatId = chatId;
    this.onTakenBack = onTakenBack;
    this.takenBack.promise.catch(() => undefined);
  }

  public get isTakenBack(): boolean {
    return this.isOver;
  }

  public takeBack(): void {
    if (this.isOver)
      return;
    this.isOver = true;
    this.takenBack.reject(this.refusal());
    this.onTakenBack();
  }

  public requireWanted(): void {
    if (this.isOver)
      throw this.refusal();
  }

  public async waitAsync<T>(saving: Promise<T>): Promise<T> {
    const stored = await Promise.race([saving, this.takenBack.promise]);
    this.requireWanted();
    return stored;
  }

  private refusal(): ServiceException {
    return new ServiceException(ErrorCode.Conflict, Resources.messageTakenBack, [this.chatId]);
  }
}
