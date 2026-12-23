/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ProviderKindInstallParams } from "@noldova/teamrun.protocol";

@TestClass
export class ProviderKindInstallParamsTests {
  @TestMethod
  public namesAVersionOnlyWhenOneIsAskedFor(): void {
    const named = ProviderKindInstallParams.fromJson({ kind: "codex", version: "0.180.0" });

    Assert.areEqual("{\"kind\":\"codex\",\"version\":\"0.180.0\"}", JSON.stringify(named.toJson()));
    Assert.areEqual("{\"kind\":\"codex\"}", JSON.stringify(ProviderKindInstallParams.fromJson({ kind: "codex" }).toJson()));
    Assert.isNull(new ProviderKindInstallParams("codex").version);
  }

  @TestMethod
  public refusesABlankKindAndAVersionThatIsNoText(): void {
    Assert.throws(() => new ProviderKindInstallParams(" "), ArgumentException);
    Assert.areEqual("$.version", Assert.throws(() => ProviderKindInstallParams.fromJson({ kind: "codex", version: 1 }), JsonException).path);
  }
}
