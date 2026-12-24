/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ExecFileOptionsWithStringEncoding } from "node:child_process";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { DriveTargets, ShareWalk } from "@noldova/teamrun.core";

@TestClass
export class DriveTargetsTests {
  @TestMethod
  @TestData("", "Local name        Z:\r\nRemote name       \\\\files\\my plans\r\nResource type     Disk\r\nThe command completed successfully.\r\n\r\n", "\\\\files\\my plans")
  @TestData("", "Lokaler Name      Z:\r\nRemotename        \\\\files\\C$\r\nRessourcentyp     Platte\r\nStatus            Getrennt\r\n", "\\\\files\\C$")
  @TestData("Y:\\: => UNC\\other\\share\r\nZ:\\: => UNC\\files\\plans\\old\r\n", "", "\\\\files\\plans\\old")
  @TestData("Z:\\: => C:\\work\\site\r\n", "", "C:\\work\\site")
  @TestData("Y:\\: => C:\\work\\site\r\n", "", null)
  public async readsTheShareOfAMappedDriveAndTheFolderOfASubstitutedOne(substituted: string, mapped: string, target: string | null): Promise<void> {
    Assert.areEqual(target, await DriveTargetsTests.printing(substituted, mapped).findAsync("Z"));
  }

  @TestMethod
  public async runsWindowsOwnProgramsFromTheirOwnFolderAndAsksForAMappingOnlyWhenTheDriveStandsForNoFolder(): Promise<void> {
    const calls: string[] = [];
    const answering = (substituted: string): DriveTargets => new DriveTargets((file, args, options) => {
      calls.push([file, ...args, options.cwd, options.encoding, options.windowsHide].join("|"));
      return Promise.resolve(file.endsWith("subst.exe") ? substituted : "");
    }, "D:\\Windows");

    await answering("").findAsync("Z");
    await answering("Z:\\: => C:\\work\r\n").findAsync("Z");

    const [list, share] = ["D:\\Windows\\System32\\subst.exe|D:\\Windows\\System32|utf8|true", "D:\\Windows\\System32\\net.exe|use|Z:|D:\\Windows\\System32|utf8|true"];
    Assert.areEqual([list, share, list].join("\n"), calls.join("\n"));
  }

  @TestMethod
  public async findsNoTargetWhenWindowsKnowsNoShareForTheDriveAndPassesOnAnyOtherFailure(): Promise<void> {
    const failing = (failure: Error): DriveTargets => new DriveTargets(file => file.endsWith("net.exe") ? Promise.reject(failure) : Promise.resolve(""));

    Assert.isNull(await failing(Object.assign(new Error("net use"), { code: 2 })).findAsync("Z"));
    const messages: string[] = [];
    for (const failure of [Object.assign(new Error("denied"), { code: 5 }), new Error("stopped")])
      messages.push((await Assert.throwsAsync(() => failing(failure).findAsync("Z"), Error)).message);

    Assert.areEqual("denied|stopped", messages.join("|"));
  }

  @TestMethod
  @TestData("subst.exe")
  @TestData("net.exe")
  public async endsAQuestionThatNeverAnswersSoAPlainFolderOnTheDriveGetsItsCard(silent: string): Promise<void> {
    const ended: string[] = [];
    const targets = new DriveTargets((file, _, options) => file.endsWith(silent) ? DriveTargetsTests.untilEndedAsync(options).finally(() => ended.push(silent)) : Promise.resolve(""),
      "C:\\Windows", 1);

    const found = await new ShareWalk(() => Promise.resolve(null), t => targets.findAsync(t)).followAsync("D:\\plans", ["C:\\repo"]);

    Assert.areEqual(JSON.stringify(["D:\\plans", false, [silent]]), JSON.stringify([found.path, found.isNear, ended]));
  }

  @TestMethod
  @TestData("", "Remote name       \\\\files\\pr\uFFFDf\r\n")
  @TestData("Z:\\: => C:\\work\\?\r\n", "")
  public async refusesATargetWindowsCouldNotPrint(substituted: string, mapped: string): Promise<void> {
    const failure = await Assert.throwsAsync(() => DriveTargetsTests.printing(substituted, mapped).findAsync("Z"), Error);

    Assert.areEqual("Windows gave the target of drive Z: with characters it can't print.", failure.message);
  }

  @TestMethod
  public async asksTheRealWindowsAboutItsOwnDriveAndFailsWhereThereIsNone(): Promise<void> {
    const answer = await new DriveTargets(undefined, undefined, 30_000).findAsync("C").catch(() => "no Windows");

    Assert.areEqual(process.platform === "win32" ? null : "no Windows", answer);
    await Assert.throwsAsync(() => new DriveTargets(undefined, "C:\\no-windows-here").findAsync("C"), Error);
  }

  @TestMethod
  public async givesWhatAProgramPrintsAndEndsOneThatRunsOnWhenItsQuestionEnds(): Promise<void> {
    Assert.areEqual("a b", await DriveTargets.runAsync(process.execPath, ["-e", "process.stdout.write('a b')"], { encoding: "utf8" }));

    const failure = await Assert.throwsAsync(() => DriveTargets.runAsync(process.execPath, ["-e", "setInterval(() => undefined, 1000)"],
      { encoding: "utf8", signal: AbortSignal.timeout(1) }), Error);
    Assert.areEqual("AbortError", failure.name);
  }

  @TestMethod
  public findsWindowsFolderInTheEnvironmentOrTakesItsUsualOne(): void {
    Assert.areEqual("D:\\Windows|C:\\Windows", [{ SystemRoot: "D:\\Windows" }, {}].map(t => DriveTargets.systemRootOf(t)).join("|"));
  }

  private static printing(substituted: string, mapped: string): DriveTargets {
    return new DriveTargets(file => Promise.resolve(file.endsWith("subst.exe") ? substituted : mapped));
  }

  private static untilEndedAsync(options: ExecFileOptionsWithStringEncoding): Promise<string> {
    return new Promise((_, reject) => options.signal?.addEventListener("abort", () => reject(new Error("ended")), { once: true }));
  }
}
