/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

@TestClass
export class LongTextsTests {
  @TestMethod
  public readsUnbrokenRunsOfFourAndAHalfMillionCharactersInAProcessWhoseEngineNoLongerOptimizesPatterns(): void {
    const script = `import { CommandOutputDecoder, OpencodeLevelReader, Resources } from "@noldova/teamrun.providers";
      const long = "a".repeat(4_500_000);
      const levels = new OpencodeLevelReader(() => { throw new Error("Not launched"); }).read(\`\${long}/x\\n{}\\na/one\\n{ "variants": { "high": {} } }\`);
      process.stdout.write([CommandOutputDecoder.decode("a\\0".repeat(4_500_000)).length, [...levels.keys()].join(),
        \`rm\${" ".repeat(4_500_000)}x\`.split(Resources.commandWordBreakPattern).filter(t => t.length > 0).join()].join("|"));`;

    const run = spawnSync(process.execPath, ["--no-regexp-optimization", "--input-type=module", "--eval", script],
      { cwd: fileURLToPath(new URL(".", import.meta.url)), encoding: "utf8" });

    Assert.areEqual("4500000|a/one|rm,x", run.stdout, run.stderr);
  }
}
