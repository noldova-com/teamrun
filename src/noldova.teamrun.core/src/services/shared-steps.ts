/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IClock } from "../interfaces/i-clock.js";
import type { IMessagesService } from "../interfaces/i-messages.service.js";
import { Resources } from "../resources.js";
import { StepPace } from "./step-pace.js";

export class SharedSteps {
  private static last: Promise<void> = Promise.resolve();
  private static waiting: number = 0;
  private static current: symbol | null = null;
  private readonly messages: IMessagesService;
  private readonly clock: IClock;
  private begun: number;

  private constructor(messages: IMessagesService, clock: IClock) {
    this.messages = messages;
    this.clock = clock;
    this.begun = clock.now();
  }

  public static async startAsync(messages: IMessagesService, clock: IClock = performance): Promise<SharedSteps> {
    await SharedSteps.takeTurnAsync(messages);
    return new SharedSteps(messages, clock);
  }

  public static async joinAsync(messages: IMessagesService): Promise<void> {
    if (SharedSteps.waiting > 0 || !Object.isNull(SharedSteps.current))
      await SharedSteps.takeTurnAsync(messages);
    else
      SharedSteps.begin(messages);
  }

  public async nextAsync(): Promise<void> {
    await SharedSteps.takeTurnAsync(this.messages);
    this.begun = this.clock.now();
  }

  public async nextWhenLongAsync(): Promise<void> {
    if (this.clock.now() - this.begun >= Resources.sharedStepMilliseconds)
      await this.nextAsync();
  }

  private static async takeTurnAsync(messages: IMessagesService): Promise<void> {
    SharedSteps.waiting++;
    SharedSteps.last = SharedSteps.last.then(() => StepPace.yieldAsync()).then(() => messages.whenFreeAsync());
    await SharedSteps.last;
    SharedSteps.waiting--;
    SharedSteps.begin(messages);
  }

  private static begin(messages: IMessagesService): void {
    const step = Symbol();
    SharedSteps.current = step;
    void messages.whenFreeAsync().then(() => StepPace.yieldAsync()).then(() => {
      if (SharedSteps.current === step)
        SharedSteps.current = null;
    });
  }
}
