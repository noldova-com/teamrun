/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Signal } from "@angular/core";

import type { FanOutMessage } from "./fan-out-message";
import { FanOutSend } from "./fan-out-send";

export class ComposerFanOut {
  public readonly send: (message: Promise<FanOutMessage | null>) => Promise<boolean>;
  public readonly reach: Signal<string>;
  public readonly running: Signal<boolean>;
  public readonly stopping: Signal<boolean>;
  public readonly stop: () => Promise<void>;

  public constructor(send: (message: Promise<FanOutMessage | null>) => Promise<boolean>, reach: Signal<string>, running: Signal<boolean>,
    stopping: Signal<boolean>, stop: () => Promise<void>) {
    this.send = send;
    this.reach = reach;
    this.running = running;
    this.stopping = stopping;
    this.stop = stop;
  }

  public start(): FanOutSend {
    return new FanOutSend(this);
  }
}
