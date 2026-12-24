/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { DriveTargets } from "@noldova/teamrun.core";

@TestClass
export class DriveTargetsTests {
  @TestMethod
  @TestData("Local name        Z:\r\nRemote name       \\\\files\\my plans\r\nResource type     Disk\r\nThe command completed successfully.\r\n\r\n", "\\\\files\\my plans")
  @TestData("Lokaler Name      Z:\r\nRemotename        \\\\files\\C$\r\nRessourcentyp     Platte\r\nStatus            Getrennt\r\n", "\\\\files\\C$")
  @TestData("Z:\\: => UNC\\files\\plans\\old\r\n", "\\\\files\\plans\\old")
  @TestData("Z:\\: => C:\\work\\site\r\n", "C:\\work\\site")
  @TestData("", null)
  public async readsTheShareOfAMappedDriveAndTheFolderOfASubstitutedOne(printed: string, target: string | null): Promise<void> {
    Assert.areEqual(target, await new DriveTargets(() => Promise.resolve({ stdout: printed })).findAsync("Z"));
  }

  @TestMethod
  public async runsWindowsOwnProgramsFromTheirOwnFolder(): Promise<void> {
    const calls: string[] = [];
    const targets = new DriveTargets((file, args, options) => {
      calls.push(JSON.stringify([file, args, options]));
      return Promise.resolve({ stdout: "" });
    }, "D:\\Windows");

    await targets.findAsync("Z");

    Assert.areEqual(JSON.stringify(["D:\\Windows\\System32\\cmd.exe", ["/d", "/c", "subst | findstr /b /i \"Z:\" || net use Z:"],
      { cwd: "D:\\Windows\\System32", windowsHide: true, windowsVerbatimArguments: true }]), calls.join("|"));
  }

  @TestMethod
  public async findsNoTargetWhenWindowsKnowsNoShareForTheDriveAndPassesOnAnyOtherFailure(): Promise<void> {
    const failing = (failure: Error): DriveTargets => new DriveTargets(() => Promise.reject(failure));

    Assert.isNull(await failing(Object.assign(new Error("net use"), { code: 2 })).findAsync("Z"));
    const messages: string[] = [];
    for (const failure of [Object.assign(new Error("denied"), { code: 5 }), new Error("stopped")])
      messages.push((await Assert.throwsAsync(() => failing(failure).findAsync("Z"), Error)).message);

    Assert.areEqual("denied|stopped", messages.join("|"));
  }

  @TestMethod
  @TestData("Remote name       \\\\files\\pr\uFFFDf\r\n")
  @TestData("Z:\\: => C:\\work\\?\r\n")
  public async refusesATargetWindowsCouldNotPrint(printed: string): Promise<void> {
    const failure = await Assert.throwsAsync(() => new DriveTargets(() => Promise.resolve({ stdout: printed })).findAsync("Z"), Error);

    Assert.areEqual("Windows gave the target of drive Z: with characters it can't print.", failure.message);
  }

  @TestMethod
  public async asksTheRealWindowsAboutItsOwnDriveAndFailsWhereThereIsNone(): Promise<void> {
    const answer = await new DriveTargets().findAsync("C").catch(() => "no Windows");

    Assert.areEqual(process.platform === "win32" ? null : "no Windows", answer);
    await Assert.throwsAsync(() => new DriveTargets(undefined, "C:\\no-windows-here").findAsync("C"), Error);
  }
}
