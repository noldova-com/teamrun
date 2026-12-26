/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { HistoryView } from "./history-view.fixture";

export class DrawnFrames {
  public static readonly STILL: number = 60;
  public static readonly MOST: number = 120;

  public static async untilAsync(look: () => string, wanted: string, what: string,
    frameAsync: () => Promise<void> = () => HistoryView.renderedFrameAsync()): Promise<void> {
    const seen: string[] = [];
    let still = 0;
    for (let frames = 1; frames <= DrawnFrames.MOST && still < DrawnFrames.STILL; frames++) {
      await frameAsync();
      const now = look();
      if (now === wanted)
        return;
      still = now === seen.at(-1) ? still + 1 : 0;
      seen.push(now);
    }
    throw new Error(`${what}: expected ${wanted}, but ${seen.length} drawn frames showed ${DrawnFrames.format(seen)}.`);
  }

  public static async duringAsync<T>(look: () => T, change: () => Promise<void>,
    frameAsync: () => Promise<void> = () => HistoryView.renderedFrameAsync()): Promise<readonly T[]> {
    const seen: T[] = [];
    let isOver = false;
    const watchAsync = async (): Promise<void> => {
      while (!isOver) {
        await frameAsync();
        seen.push(look());
      }
    };
    const watching = watchAsync();
    try {
      await change();
    }
    finally {
      isOver = true;
      await watching;
    }
    return seen;
  }

  private static format(seen: readonly string[]): string {
    const starts = seen.flatMap((t, i) => t === seen[i - 1] ? [] : [i]);
    return starts.map((t, i) => {
      const count = (starts[i + 1] ?? seen.length) - t;
      return count === 1 ? seen[t] : `${seen[t]} (${count} frames)`;
    }).join(", ");
  }
}
