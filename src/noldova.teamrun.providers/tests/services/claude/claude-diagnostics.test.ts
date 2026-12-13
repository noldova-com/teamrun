/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { TurnOutcome, TurnResult } from "@noldova/teamrun.core";
import { ObservedSettings } from "@noldova/teamrun.protocol";
import { ClaudeDiagnostics, ClaudeOutputScope, ProviderRefusedException, Resources, SecretMask } from "@noldova/teamrun.providers";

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

  @TestMethod
  public holdsBackAPossibleKeyStartOnlyWhileAKeyIsKeptAndMasksObservedSettingsAndResults(): void {
    const plain = new ClaudeDiagnostics();
    const scope = new ClaudeOutputScope();
    const diagnostics = new ClaudeDiagnostics();
    const key = "sk-ant-api03-placeholder0123456789abcdefghijklmnopqrstuvwxyz";
    diagnostics.keep(new SecretMask(key));
    const secret = Resources.hiddenProcessSecret;

    const unkept = [plain.isHiding, plain.holdBack("all of it"), plain.outputOf("t", "all of it", scope), plain.endOutput("t", scope)];
    const held = [diagnostics.isHiding, diagnostics.holdBack(`says ${key.slice(0, 30)}`), diagnostics.holdBack(`short text`),
      diagnostics.holdBack(`a ${key} then words that follow it`)];
    const outputs = [diagnostics.outputOf("t", `out ${key.slice(0, 10)}`, scope), diagnostics.outputOf("t", `${key.slice(10)} and the rest of the line`, scope),
      diagnostics.endOutput("t", scope), diagnostics.endOutput("none", scope)];
    const observed = diagnostics.hideObserved(new ObservedSettings(null, `model ${key}`, null, null));
    const result = diagnostics.hideResult(new TurnResult(TurnOutcome.Failed, null, new ObservedSettings("claude", null, null, key), `broke ${key}`));

    Assert.areEqual(JSON.stringify([false, "all of it", "all of it", String.empty]), JSON.stringify(unkept));
    Assert.areEqual(JSON.stringify([true, "says ", "short ", `a ${secret} then words that follow `]), JSON.stringify(held));
    Assert.areEqual(`out ${secret} and the rest of the line`, outputs.join(String.empty));
    Assert.areEqual("out ", outputs[0]);
    Assert.areEqual(JSON.stringify(["Local: http://localhost:5173/\n", "ready\n"]),
      JSON.stringify([diagnostics.outputOf("server", "Local: http://localhost:5173/\n", scope), diagnostics.outputOf("server", "ready\n", scope)]));
    Assert.areEqual(JSON.stringify([null, `model ${secret}`]), JSON.stringify([observed.kind, observed.model]));
    Assert.areEqual(JSON.stringify([secret, `broke ${secret}`]), JSON.stringify([result.observed.harnessVersion, result.error]));
    Assert.isTrue(diagnostics.isClean("nothing secret"));
    Assert.isFalse(diagnostics.isClean(key.slice(0, 30)));
    Assert.isNull(diagnostics.hideOrNull(null));
  }
}
