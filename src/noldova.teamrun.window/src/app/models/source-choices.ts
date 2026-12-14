/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";

export class SourceChoices {
  public readonly lines: WritableSignal<ReadonlyMap<string, boolean>> = signal(new Map());
  public readonly members: WritableSignal<ReadonlyMap<string, boolean>> = signal(new Map());
  public readonly runs: WritableSignal<ReadonlyMap<string, boolean>> = signal(new Map());
  public readonly replies: WritableSignal<ReadonlySet<string>> = signal(new Set());
  public readonly shown: WritableSignal<ReadonlySet<string>> = signal(new Set());
  public readonly closed: WritableSignal<ReadonlySet<string>> = signal(new Set());

  public static lineKeyOf(messageId: string, index: number): string {
    return `${messageId}:${index}`;
  }
}
