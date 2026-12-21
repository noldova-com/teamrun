/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";

import type { MessageControlState } from "./message-control-state";

export class MessageIndexEntry {
  private readonly kept: WritableSignal<MessageControlState | null>;

  public readonly id: string;
  public readonly sequence: number;
  public height: number | null;

  public constructor(id: string, sequence: number) {
    this.id = id;
    this.sequence = sequence;
    this.height = null;
    this.kept = signal(null);
  }

  public get controls(): MessageControlState | null {
    return this.kept();
  }

  public set controls(value: MessageControlState | null) {
    this.kept.set(value);
  }
}
