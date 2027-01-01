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
import { ProviderKindInstallation, ProviderKindInstallState } from "@noldova/teamrun.protocol";

@TestClass
export class ProviderKindInstallationTests {
  private static readonly json: object = { kind: "claude", state: "Installing", reason: null, received: 420, total: 1000, version: "2.1.211", update: null, cancellable: false,
    missingTool: null, foundPath: null, notice: null, waits: false, updatedVersion: null, updatedAt: null, installsAt: null };

  @TestMethod
  public roundTripsThroughJson(): void {
    const value = ProviderKindInstallation.fromJson(ProviderKindInstallationTests.json);

    Assert.areEqual(ProviderKindInstallState.Installing, value.state);
    Assert.isFalse(value.cancellable);
    Assert.areEqual(JSON.stringify(ProviderKindInstallationTests.json), JSON.stringify(value.toJson()));
  }

  @TestMethod
  public carriesTheInstalledVersionAndTheUpdateWithTheReasonTheLastUpdateFailed(): void {
    const json = { kind: "claude", state: "Installed", reason: "The download failed.", received: 0, total: 0, version: "2.1.211", update: "2.1.212", cancellable: true,
      missingTool: null, foundPath: null, notice: null, waits: false, updatedVersion: null, updatedAt: null, installsAt: null };
    const value = ProviderKindInstallation.fromJson(json);

    Assert.areEqual("2.1.211", value.version);
    Assert.areEqual("2.1.212", value.update);
    Assert.areEqual("The download failed.", value.reason);
    Assert.areEqual(JSON.stringify(json), JSON.stringify(value.toJson()));
  }

  @TestMethod
  public carriesTheToolAnUnavailableInstallLacks(): void {
    const json = { kind: "antigravity", state: "Unavailable", reason: "Installing Antigravity needs unzip, which this computer does not have.", received: 0, total: 0,
      version: null, update: null, cancellable: true, missingTool: "unzip", foundPath: null, notice: null, waits: false, updatedVersion: null, updatedAt: null, installsAt: null };
    const value = ProviderKindInstallation.fromJson(json);

    Assert.areEqual("unzip", value.missingTool);
    Assert.areEqual(JSON.stringify(json), JSON.stringify(value.toJson()));
    Assert.areEqual("unzip", new ProviderKindInstallation("antigravity", ProviderKindInstallState.Unavailable, json.reason, 0, 0, null, null, true, "unzip").missingTool);
  }

  @TestMethod
  public readsAnInstallationWithoutTheKeysAnOlderSenderLacksAsNamingNone(): void {
    const { missingTool: _missingTool, foundPath: _foundPath, notice: _notice, waits: _waits, updatedVersion: _updatedVersion, updatedAt: _updatedAt, installsAt: _installsAt, ...older } = new ProviderKindInstallation("claude", ProviderKindInstallState.NotInstalled).toJson();
    const value = ProviderKindInstallation.fromJson(older);

    Assert.isNull(value.missingTool);
    Assert.isNull(value.foundPath);
    Assert.isNull(value.notice);
    Assert.areEqual(JSON.stringify({ ...older, missingTool: null, foundPath: null, notice: null, waits: false, updatedVersion: null, updatedAt: null, installsAt: null }), JSON.stringify(value.toJson()));
  }

  @TestMethod
  public carriesTheNoticeAboutHowTeamRunRunsTheKind(): void {
    const json = { kind: "antigravity", state: "Installed", reason: null, received: 0, total: 0, version: "1.5.28", update: null, cancellable: true,
      missingTool: null, foundPath: null, notice: "TeamRun couldn't check for updates.", waits: false, updatedVersion: null, updatedAt: null, installsAt: null };
    const value = ProviderKindInstallation.fromJson(json);

    Assert.areEqual(json.notice, value.notice);
    Assert.areEqual(JSON.stringify(json), JSON.stringify(value.toJson()));
    Assert.areEqual("shown", new ProviderKindInstallation("codex", ProviderKindInstallState.Installed, null, 0, 0, "0.171.0", null, true, null, null, "shown").notice);
  }

  @TestMethod
  public carriesTheLastUpdateAndWhetherAnUpdateWaits(): void {
    const installed = new ProviderKindInstallation("codex", ProviderKindInstallState.Installed, null, 0, 0, "0.179.0", null, true, null, null, null, false, "0.179.0",
      "2026-12-22T18:00:00.000Z");
    const waiting = new ProviderKindInstallation("codex", ProviderKindInstallState.Installing, null, 0, 0, "0.178.0", null, true, null, null, null, true);

    const read = [installed, waiting].map(t => ProviderKindInstallation.fromJson(t.toJson()));

    Assert.areEqual("false 0.179.0 2026-12-22T18:00:00.000Z,true null null", read.map(t => `${t.waits} ${t.updatedVersion} ${t.updatedAt}`).join(","));
  }

  @TestMethod
  public carriesWhenItsUpdateInstallsItself(): void {
    const value = new ProviderKindInstallation("codex", ProviderKindInstallState.Installed, null, 0, 0, "0.178.0", "0.179.0", true, null, null, null, false, null, null,
      "2026-12-23T18:00:00.000Z");

    Assert.areEqual("2026-12-23T18:00:00.000Z", ProviderKindInstallation.fromJson(value.toJson()).installsAt);
  }

  @TestMethod
  public carriesThePathOfACopyFoundOutsideTeamRunsOwnInstall(): void {
    const json = { kind: "codex", state: "Installed", reason: null, received: 0, total: 0, version: "0.166.0", update: null, cancellable: true, missingTool: null,
      foundPath: "/opt/homebrew/bin/codex", notice: null, waits: false, updatedVersion: null, updatedAt: null, installsAt: null };
    const value = ProviderKindInstallation.fromJson(json);

    Assert.areEqual("/opt/homebrew/bin/codex", value.foundPath);
    Assert.areEqual(JSON.stringify(json), JSON.stringify(value.toJson()));
    Assert.areEqual("/bin/codex", new ProviderKindInstallation("codex", ProviderKindInstallState.Installed, null, 0, 0, "0.166.0", null, true, null, "/bin/codex").foundPath);
  }

  @TestMethod
  public startsWithNoReasonNothingReceivedNoVersionsAndCancellable(): void {
    const value = new ProviderKindInstallation("antigravity", ProviderKindInstallState.NotInstalled);

    Assert.areEqual("{\"kind\":\"antigravity\",\"state\":\"NotInstalled\",\"reason\":null,\"received\":0,\"total\":0,\"version\":null,\"update\":null,\"cancellable\":true,\"missingTool\":null,\"foundPath\":null,\"notice\":null,\"waits\":false,\"updatedVersion\":null,\"updatedAt\":null,\"installsAt\":null}",
      JSON.stringify(value.toJson()));
    Assert.throws(() => new ProviderKindInstallation(" ", ProviderKindInstallState.Installed), ArgumentException);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    for (const [field, value] of [["kind", ""], ["state", "Broken"], ["reason", 1], ["received", "1"], ["total", null], ["version", 2], ["update", false], ["cancellable", "no"],
      ["missingTool", 3], ["foundPath", 4]] as const) {
      const exception = Assert.throws(() => ProviderKindInstallation.fromJson({ ...ProviderKindInstallationTests.json, [field]: value }, "$.payload"), JsonException);
      Assert.areEqual(`$.payload.${field}`, exception.path, field);
    }
  }
}
