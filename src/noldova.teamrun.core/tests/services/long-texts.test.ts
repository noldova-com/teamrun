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
    const script = `import { Resources, TitleLanguage } from "@noldova/teamrun.core";
      const long = "a".repeat(4_500_000);
      process.stdout.write([Resources.slashCommandPattern.test(\`/\${long}\`), [...\`{\${long}}{name}\`.matchAll(Resources.instructionVariablePattern)].length,
        TitleLanguage.fits("Read the marker", \`Read\${" ".repeat(4_500_000)}the marker\`)].join("|"));`;

    const run = spawnSync(process.execPath, ["--no-regexp-optimization", "--input-type=module", "--eval", script],
      { cwd: fileURLToPath(new URL(".", import.meta.url)), encoding: "utf8" });

    Assert.areEqual("false|1|true", run.stdout, run.stderr);
  }
}
