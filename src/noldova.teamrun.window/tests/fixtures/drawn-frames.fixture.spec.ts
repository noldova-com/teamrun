/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DrawnFrames } from "./drawn-frames.fixture";
import { HistoryView } from "./history-view.fixture";

class CountedFrames {
  public count: number = 0;

  public readonly nextAsync = (): Promise<void> => {
    this.count++;
    return Promise.resolve();
  };
}

describe("DrawnFrames", () => {
  let frames: CountedFrames;

  beforeEach(() => {
    frames = new CountedFrames();
  });

  it("looks only after a frame, and ends with the first one that shows what it waits for", async () => {
    const looks: number[] = [];

    await DrawnFrames.untilAsync(() => {
      looks.push(frames.count);
      return String(frames.count);
    }, "3", "the count", frames.nextAsync);

    expect(looks).toEqual([1, 2, 3]);
  });

  it("goes on while what it sees changes, and counts the still frames anew after each change", async () => {
    await DrawnFrames.untilAsync(() => frames.count < 50 ? "200" : frames.count < 100 ? "1392" : "1472", "1472", "the width", frames.nextAsync);

    expect(frames.count).toBe(100);
  });

  it("fails after a number of frames without a change, naming how many it saw and each value", async () => {
    await expect(DrawnFrames.untilAsync(() => frames.count === 1 ? "956" : "1392", "1472", "the width", frames.nextAsync))
      .rejects.toThrow(new Error("the width: expected 1472, but 62 drawn frames showed 956, 1392 (61 frames)."));
  });

  it("fails when what it sees never stops changing", async () => {
    await expect(DrawnFrames.untilAsync(() => frames.count % 2 === 0 ? "1392" : "1400", "1472", "the width", frames.nextAsync))
      .rejects.toThrow(/^the width: expected 1472, but 120 drawn frames showed 1400, 1392, 1400, /u);
  });

  it("looks after every frame of a change, and not once more after a change that failed", async () => {
    const changeAsync = async (): Promise<void> => {
      while (frames.count < 3)
        await Promise.resolve();
    };
    const seen = await DrawnFrames.duringAsync(() => frames.count, changeAsync, frames.nextAsync);

    await expect(DrawnFrames.duringAsync(() => frames.count, () => Promise.reject(new Error("The change failed.")), frames.nextAsync)).rejects.toThrow("The change failed.");
    const last = frames.count;
    await HistoryView.renderedFrameAsync();

    expect(seen.slice(0, 3)).toEqual([1, 2, 3]);
    expect(frames.count).toBe(last);
  });
});
