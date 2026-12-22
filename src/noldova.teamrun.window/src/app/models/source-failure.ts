/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SourceFailure {
  public readonly key: string;
  public readonly text: string;
  public readonly retry: (() => void) | null;

  public constructor(key: string, text: string, retry: (() => void) | null) {
    this.key = key;
    this.text = text;
    this.retry = retry;
  }

  public static unique(failures: readonly SourceFailure[]): readonly SourceFailure[] {
    const first = new Map<string, SourceFailure>();
    for (const failure of failures)
      if (!first.has(failure.key))
        first.set(failure.key, failure);
    return [...first.values()];
  }
}
