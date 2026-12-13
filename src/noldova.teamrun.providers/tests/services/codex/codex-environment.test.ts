/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CodexEnvironment } from "@noldova/teamrun.providers";

@TestClass
export class CodexEnvironmentTests {
  @TestMethod
  public dropsApiKeysAndPointsAtTheProfile(): void {
    const base = { PATH: "p", OPENAI_API_KEY: "secret", CODEX_API_KEY: "secret", CODEX_HOME: "C:/default" };

    const profiled = CodexEnvironment.build(base, "C:/profile");
    const shared = CodexEnvironment.build(base, null);

    Assert.areEqual("p", profiled["PATH"]);
    Assert.isUndefined(profiled["OPENAI_API_KEY"]);
    Assert.isUndefined(profiled["CODEX_API_KEY"]);
    Assert.areEqual("C:/profile", profiled["CODEX_HOME"]);
    Assert.areEqual("C:/default", shared["CODEX_HOME"]);
    Assert.isUndefined(shared["OPENAI_API_KEY"]);
  }

  @TestMethod
  public dropsApiKeysAndTheProfileVariableWhateverTheirCaseSinceWindowsReadsNamesInAnyCase(): void {
    const base = { Path: "p", Openai_Api_Key: "secret", codex_api_key: "secret", Codex_Home: "C:/default" };

    const profiled = CodexEnvironment.build(base, "C:/profile");

    Assert.areEqual(JSON.stringify({ Path: "p", CODEX_HOME: "C:/profile" }), JSON.stringify(profiled));
    Assert.isTrue(CodexEnvironment.withholds("openai_api_key"));
    Assert.isFalse(CodexEnvironment.withholds("OPENAI_ORGANIZATION"));
  }
}
