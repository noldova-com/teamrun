/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ClaudeDiagnostics, ProviderRefusedException, Resources, SecretMask } from "@noldova/teamrun.providers";

import { RecordingLog } from "../../fixtures/recording-log.fixture.js";

@TestClass
export class ClaudeDiagnosticsTests {
  @TestMethod
  public hidesEveryKeptKeyInItsLinesDescriptionsAndFailuresAndLeavesOtherErrorsAsTheyAre(): void {
    const log = new RecordingLog();
    const diagnostics = new ClaudeDiagnostics(log);
    const other = new Error("nothing secret");

    diagnostics.keep(new SecretMask("sk-first-key"));
    diagnostics.keep(new SecretMask("sk-second-key"));
    diagnostics.write("sk-first-key then sk-second-key");
    const described = diagnostics.describe(new Error("refused sk-second-key"));
    const hidden = diagnostics.hiddenFailure(new Error("closed sk-first-key"));

    Assert.areEqual(JSON.stringify([`${Resources.hiddenProcessSecret} then ${Resources.hiddenProcessSecret}`]), JSON.stringify(log.lines));
    Assert.areEqual(`refused ${Resources.hiddenProcessSecret}`, described);
    Assert.areEqual(`closed ${Resources.hiddenProcessSecret}`, hidden instanceof ProviderRefusedException ? hidden.message : null);
    Assert.isTrue(diagnostics.hiddenFailure(other) === other);
  }

  @TestMethod
  public keepsOneMaskPerKeyAndGivesItselfForItsOwnLog(): void {
    const diagnostics = new ClaudeDiagnostics();

    diagnostics.keep(new SecretMask("sk-same-key"));
    diagnostics.keep(new SecretMask("sk-same-key"));
    diagnostics.write("sk-same-key");

    Assert.isTrue(new SecretMask("sk-same-key").matches(new SecretMask("sk-same-key")));
    Assert.isFalse(new SecretMask("sk-same-key").matches(new SecretMask("sk-other-ke")));
    Assert.isTrue(ClaudeDiagnostics.of(diagnostics) === diagnostics);
    Assert.areEqual("plain sk-same-key", ClaudeDiagnostics.of(null).describe(new Error("plain sk-same-key")));
    Assert.areEqual(`a ${Resources.hiddenProcessSecret} b`, diagnostics.hide("a sk-same-key b"));
  }

  @TestMethod
  public hidesTheKeyInEveryStringOfAValueAndLeavesItsOtherPartsAsTheyAre(): void {
    const diagnostics = new ClaudeDiagnostics();
    diagnostics.keep(new SecretMask("sk-value-key"));

    const hidden = diagnostics.hideValue({ "sk-value-key": ["run sk-value-key", 3, true, null, { nested: "sk-value-key" }], plain: "kept" });

    Assert.areEqual(JSON.stringify({ [Resources.hiddenProcessSecret]: [`run ${Resources.hiddenProcessSecret}`, 3, true, null,
      { nested: Resources.hiddenProcessSecret }], plain: "kept" }), JSON.stringify(hidden));
  }
}
