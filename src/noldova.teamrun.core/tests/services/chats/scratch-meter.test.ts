/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, rmSync, type Stats, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mock } from "node:test";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, ScratchMeter } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { ServiceException } from "@noldova/teamrun.services";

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
  public async failsACountWhoseDiskAnswersNothingAndGoesOnWithTheNext(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    writeFileSync(join(directory.path, "a.txt"), "123");
    const stuck = join(directory.path, "stuck");
    const timer = new ManualTimer();
    const meter = new ScratchMeter(timer);
    const statAsync = ScratchMeter.statAsync.bind(ScratchMeter);
    const stats = mock.method(ScratchMeter, "statAsync", (path: string) => path === stuck ? new Promise(() => undefined) : statAsync(path));

    try {
      const begun = timer.delayed;
      const failed = Assert.throwsAsync(() => meter.measureAsync(stuck), ServiceException);
      const next = meter.measureAsync(directory.path);
      await begun;
      timer.advance(Resources.scratchStuckTime);

      Assert.areEqual(Resources.scratchCountStuck, (await failed).message);
      Assert.areEqual(3, await next);
      Assert.areEqual(0, timer.pending);
    }
    finally {
      stats.mock.restore();
    }
  }

  @TestMethod
  public async keepsCountingWhileTheDiskAnswersAndLetsGoOfAStuckCountOnceItIsStopped(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    writeFileSync(join(directory.path, "a.txt"), "123");
    const timer = new ManualTimer();
    const meter = new ScratchMeter(timer);
    const reached = Promise.withResolvers<void>();
    const held = Promise.withResolvers<void>();
    const statAsync = ScratchMeter.statAsync.bind(ScratchMeter);
    const stats = mock.method(ScratchMeter, "statAsync", async (path: string) => {
      if (path.endsWith("a.txt")) {
        reached.resolve();
        await held.promise;
      }
      return await statAsync(path);
    });
    const stop = new AbortController();

    try {
      const stopped = meter.measureAsync(join(directory.path, "a.txt"), stop.signal).catch((error: unknown) => error instanceof Error ? error.name : "none");
      await reached.promise;
      stop.abort();
      Assert.areEqual("AbortError", await stopped);

      const begun = timer.delayed;
      const counting = meter.measureAsync(directory.path);
      await begun;
      while (stats.mock.callCount() < 3)
        await new Promise<void>(resolve => setImmediate(resolve));
      const again = timer.delayed;
      timer.advance(Resources.scratchStuckTime);
      await again;
      held.resolve();

      Assert.areEqual(3, await counting);
    }
    finally {
      stats.mock.restore();
    }
  }

  @TestMethod
  public async tellsWhetherItCountedEverything(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const sub = join(directory.path, "own", "sub");
    const meter = new ScratchMeter();
    const statAsync = ScratchMeter.statAsync.bind(ScratchMeter);
    const countAsync = async (change: (stats: Stats | null) => Stats | null): Promise<string> => {
      mkdirSync(sub, { recursive: true });
      writeFileSync(join(directory.path, "own", "a.txt"), "123");
      const stats = mock.method(ScratchMeter, "statAsync", async (path: string) => path === sub ? change(await statAsync(path)) : await statAsync(path));
      try {
        const { files, isWhole } = await meter.countFilesAsync(join(directory.path, "own"));
        return `${files}:${isWhole}`;
      }
      finally {
        stats.mock.restore();
      }
    };

    Assert.areEqual("1:true", await countAsync(t => t));
    Assert.areEqual("1:false", await countAsync(() => null));
    Assert.areEqual("1:false", await countAsync(t => Object.isNull(t) ? null : Object.assign(t, { dev: t.dev + 1 })));
    Assert.areEqual("1:false", await countAsync(t => {
      rmSync(sub, { recursive: true });
      return t;
    }));
  }

  @TestMethod
  public async handsOverAFoldersNamesAFewAtATimeAndPassesOnWhatTheTakerThrows(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    for (let index = 0; index < 600; index++)
      writeFileSync(join(directory.path, `${index}.txt`), String.empty);
    const counts: number[] = [];
    const takeAsync = (names: readonly string[]): Promise<void> => {
      counts.push(names.length);
      return Promise.resolve();
    };

    const isRead = await ScratchMeter.readNamesAsync(directory.path, takeAsync);
    const isGoneRead = await ScratchMeter.readNamesAsync(join(directory.path, "gone"), takeAsync);

    Assert.areEqual("256,256,88", counts.join());
    Assert.areEqual("true,false", [isRead, isGoneRead].join());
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
