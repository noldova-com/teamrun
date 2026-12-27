/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { TailBuffer } from "@noldova/teamrun.providers";

@TestClass
export class TailBufferTests {
  @TestMethod
  public keepsTheLastChunks(): void {
    const buffer = new TailBuffer(2);

    Assert.isTrue(buffer.isEmpty);
    buffer.push("a");
    buffer.push("b");
    buffer.push("c");

    Assert.areEqual("bc", buffer.toString());
    Assert.isFalse(buffer.isEmpty);
    Assert.throws(() => new TailBuffer(-1), ArgumentOutOfRangeException);
  }

  @TestMethod
  public async waitsForAPatternUntilItComesTheLimitPassesOrItIsStopped(): Promise<void> {
    const buffer = new TailBuffer(5);
    const stop = new AbortController();
    const long = 60_000;
    const coming = buffer.holdsAsync(/^refused$/mu, long, stop.signal);
    const missing = buffer.holdsAsync(/^absent$/mu, long, stop.signal);

    buffer.push("a warning\nref");
    buffer.push("used\n");

    Assert.isTrue(await coming);
    Assert.isTrue(await buffer.holdsAsync(/^refused$/mu, long, stop.signal));
    Assert.isFalse(await buffer.holdsAsync(/^absent$/mu, 1, stop.signal));
    stop.abort();
    Assert.isFalse(await missing);
    Assert.isFalse(await buffer.holdsAsync(/^absent$/mu, long, stop.signal));
  }
}
