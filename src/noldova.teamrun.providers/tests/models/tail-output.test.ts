/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { TailOutput } from "@noldova/teamrun.providers";

@TestClass
export class TailOutputTests {
  @TestMethod
  public keepsTheLastBytesAtAWholeCharacterAndSaysWhetherAnyWereCut(): void {
    const read = (limit: number, chunks: readonly string[], readBetween: boolean): string => {
      const output = new TailOutput(limit);
      const seen: string[] = [];
      for (const chunk of chunks) {
        output.append(chunk);
        if (readBetween)
          seen.push(output.toString());
      }
      return JSON.stringify([...seen, output.toString(), output.truncated]);
    };

    Assert.areEqual(JSON.stringify(["ab", false]), read(4, ["a", "", "b"], false));
    Assert.areEqual(JSON.stringify(["abcd", false]), read(4, ["ab", "cd"], false));
    Assert.areEqual(JSON.stringify(["bcde", true]), read(4, ["ab", "cd", "e"], false));
    Assert.areEqual(JSON.stringify(["ab", "abcd", "bcde", "bcde", true]), read(4, ["ab", "cd", "e"], true));
    Assert.areEqual(JSON.stringify(["fg", true]), read(2, ["abc", "de", "fg"], false));
    Assert.areEqual(JSON.stringify(["é\n", true]), read(3, ["aé", "é\n"], false));
    Assert.areEqual(JSON.stringify(["\n", true]), read(2, ["é\n"], false));
    Assert.areEqual(JSON.stringify(["", true]), read(0, ["a", "b"], false));
    Assert.areEqual(JSON.stringify(["", false]), read(0, [], false));
    Assert.throws(() => new TailOutput(-1), ArgumentOutOfRangeException);
  }
}
