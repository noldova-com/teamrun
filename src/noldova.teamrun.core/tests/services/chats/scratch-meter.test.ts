/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ScratchMeter } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class ScratchMeterTests {
  @TestMethod
  public async addsUpEveryFileAtAnyDepthAndNothingBehindALink(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = join(directory.path, "own");
    const outside = join(directory.path, "outside");
    mkdirSync(join(folder, "a", "b"), { recursive: true });
    mkdirSync(outside);
    writeFileSync(join(outside, "big.bin"), Buffer.alloc(500_000));
    writeFileSync(join(folder, "a", "b", "deep.txt"), "12345");
    for (let index = 0; index < 40; index++)
      writeFileSync(join(folder, "a", `${index}.txt`), "123");
    const meter = new ScratchMeter();
    const plain = await meter.measureAsync(folder);
    symlinkSync(outside, join(folder, "link"), "junction");
    symlinkSync(folder, join(folder, "a", "loop"), "junction");

    const linked = await meter.measureAsync(folder);

    Assert.areEqual(125, plain);
    Assert.isTrue(linked >= plain && linked < 10_000);
    Assert.isTrue(await meter.measureAsync(join(folder, "link")) < 10_000);
    Assert.areEqual(5, await meter.measureAsync(join(folder, "a", "b", "deep.txt")));
    Assert.areEqual(0, await meter.measureAsync(join(folder, "gone")));
  }

  @TestMethod
  public async countsOneFolderAtATimeAndGoesOnAfterAStoppedCount(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    for (let index = 0; index < 100; index++)
      writeFileSync(join(directory.path, `${index}.txt`), "1");
    const meter = new ScratchMeter();
    const order: string[] = [];
    const stop = new AbortController();

    const first = meter.measureAsync(directory.path, stop.signal).catch((error: unknown) => {
      order.push(error instanceof Error ? error.name : "none");
      return -1;
    });
    const second = meter.measureAsync(directory.path, AbortSignal.abort()).catch(() => {
      order.push("second");
      return -2;
    });
    const third = meter.measureAsync(directory.path).then(t => {
      order.push("third");
      return t;
    });
    setImmediate(() => stop.abort());

    Assert.areEqual("-1,-2,100", (await Promise.all([first, second, third])).join());
    Assert.areEqual("AbortError,second,third", order.join());
  }

  @TestMethod
  public async handsOverAFoldersNamesAFewAtATimeAndPassesOnWhatTheTakerThrows(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    for (let index = 0; index < 20; index++)
      writeFileSync(join(directory.path, `${index}.txt`), String.empty);
    const counts: number[] = [];
    const takeAsync = (names: readonly string[]): Promise<void> => {
      counts.push(names.length);
      return Promise.resolve();
    };

    await ScratchMeter.readNamesAsync(directory.path, takeAsync);
    await ScratchMeter.readNamesAsync(join(directory.path, "gone"), takeAsync);

    Assert.areEqual("8,8,4", counts.join());
    await Assert.throwsAsync(() => ScratchMeter.readNamesAsync(directory.path, () => Promise.reject(new RangeError("taker"))), RangeError);
  }

  @TestMethod
  public async saysWhetherAFolderHoldsSomething(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const folder = join(directory.path, "own");
    mkdirSync(folder);

    Assert.isFalse(await ScratchMeter.holdsAsync(folder));
    Assert.isFalse(await ScratchMeter.holdsAsync(join(directory.path, "gone")));
    Assert.isTrue(await ScratchMeter.holdsAsync(directory.path));
  }
}
