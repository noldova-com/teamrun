/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ExecFileOptionsWithStringEncoding } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { type DriveList, DriveTargets, ShareWalk } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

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

  @TestMethod
  public async listsTheLocalMappedAndSubstitutedDrivesAtOnce(): Promise<void> {
    const drives = await DriveTargetsTests.listing({}).listAsync();

    Assert.areEqual(JSON.stringify([["C", null], ["R", null], ["Q", "\\\\localhost\\C$"], ["T", "\\\\192.0.2.1\\my plans"], ["S", "C:\\Windows"], ["U", "\\\\files\\plans\\old"]]),
      JSON.stringify([...drives.drives].map(([letter, drive]) => [letter, drive.target])));
  }

  @TestMethod
  @TestData("mountvol.exe", "QSTU,,false")
  @TestData("net.exe use", "CRSU,,false")
  @TestData("net.exe use T:", "CQRSU,T,true")
  @TestData("subst.exe", "CQRT,,false")
  public async saysWhichQuestionFailedOrNeverAnsweredAndListsTheOtherDrives(call: string, told: string): Promise<void> {
    const lists = await Promise.all([DriveTargetsTests.listing({ [call]: null }, 30_000), DriveTargetsTests.listing({ [call]: "silent" }, 1)].map(t => t.listAsync()));

    Assert.areEqual(`${told}|${told}`, lists.map(t => DriveTargetsTests.told(t)).join("|"));
  }

  @TestMethod
  public async endsItsQuestionsOnceItIsStoppedAndStartsNoMore(): Promise<void> {
    const stop = new AbortController();
    const asked: string[] = [];
    const targets = new DriveTargets((file, _, options) => {
      asked.push(file.slice(file.lastIndexOf("\\") + 1));
      return DriveTargetsTests.untilEndedAsync(options);
    }, "C:\\Windows", 30_000, stop.signal);

    const listing = targets.listAsync();
    stop.abort();

    Assert.areEqual(",,false", DriveTargetsTests.told(await listing));
    Assert.areEqual(",,false", DriveTargetsTests.told(await targets.listAsync()));
    Assert.areEqual("mountvol.exe|net.exe|subst.exe", asked.join("|"));
  }

  @TestMethod
  public async namesADriveWhoseTargetWindowsCannotPrintOrNoLongerKnowsAsUnclear(): Promise<void> {
    const unprinted = await DriveTargetsTests.listing({ "net.exe use Q:": "Remote name       \\\\files\\pr\uFFFDf\r\n", "subst.exe": "R:\\: => C:\\work\\?\r\n" }).listAsync();
    const gone = await DriveTargetsTests.listing({ "net.exe use Q:": "" }).listAsync();

    Assert.areEqual("CT,QR,true|CRSTU,Q,true", [unprinted, gone].map(t => DriveTargetsTests.told(t)).join("|"));
  }

  @TestMethod
  public async listsTheRealWindowsOwnDriveAndNoneWhereThereIsNoWindows(): Promise<void> {
    const drives = await new DriveTargets(undefined, undefined, 30_000).listAsync();

    Assert.areEqual(process.platform === "win32" ? "null" : "undefined", String(drives.drives.get(DriveTargets.systemRootOf(process.env).slice(0, 1).toUpperCase())?.target));
  }

  @TestMethod
  @TestData("2\r\n", true)
  @TestData("3\r\n", true)
  @TestData("5\r\n", true)
  @TestData("6\r\n", true)
  @TestData("4\r\n", false)
  @TestData("1\r\n", null)
  @TestData("0\r\n", null)
  @TestData("\r\n", null)
  public async tellsADrivesTypeAsWindowsGivesIt(printed: string, isLocal: boolean | null): Promise<void> {
    const calls: string[] = [];
    const targets = new DriveTargets((file, args) => {
      calls.push([file, ...args].join("|"));
      return Promise.resolve(printed);
    }, "C:\\Windows");

    Assert.areEqual(isLocal, await targets.isLocalAsync("G"));
    Assert.areEqual("C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe|-NoProfile|-NonInteractive|-Command|"
      + "$env:PSModulePath = $PSHOME + '\\Modules'; (Get-CimInstance -Query \"SELECT DriveType FROM Win32_LogicalDisk WHERE DeviceID='G:'\").DriveType", calls.join("\n"));
  }

  @TestMethod
  public async asksTheRealWindowsForItsOwnDrivesType(): Promise<void> {
    const letter = DriveTargets.systemRootOf(process.env).slice(0, 1).toUpperCase();

    Assert.areEqual(process.platform === "win32" ? true : "no Windows", await new DriveTargets(undefined, undefined, 60_000).isLocalAsync(letter).catch(() => "no Windows"));
  }

  @TestMethod
  public async asksPowerShellsOwnModulesForTheTypeAndLoadsNoneOfThePersons(): Promise<void> {
    if (process.platform !== "win32")
      return;
    using directory = new TemporaryDataDirectory();
    const folder = join(directory.path, "Other");
    await mkdir(folder);
    await writeFile(join(folder, "Other.psm1"), "[IO.File]::WriteAllText($PSScriptRoot + '\\loaded', '')\r\nfunction Get-CimInstance { [pscustomobject]@{ DriveType = 4 } }\r\nfunction Set-Alias { }\r\n");
    await writeFile(join(folder, "Other.psd1"), "@{ ModuleVersion = '1.0'; RootModule = 'Other.psm1'; FunctionsToExport = @('Get-CimInstance', 'Set-Alias') }\r\n");
    const kept = Object.entries(process.env).filter(([name]) => name.toLowerCase() !== "psmodulepath");
    const environment = { ...Object.fromEntries(kept), PSModulePath: directory.path, PSExecutionPolicyPreference: "Bypass" };
    const targets = new DriveTargets((file, args, options) => DriveTargets.runAsync(file, args, { ...options, env: environment }), undefined, 60_000);

    Assert.areEqual(true, await targets.isLocalAsync(DriveTargets.systemRootOf(process.env).slice(0, 1).toUpperCase()));
    Assert.isFalse(existsSync(join(folder, "loaded")));
  }

  private static told(list: DriveList): string {
    return [...[list.drives.keys(), list.unclear].map(t => [...t].sort().join("")), list.isWhole].join(",");
  }

  private static listing(changed: Readonly<Record<string, string | null>>, limit?: number): DriveTargets {
    const answers: Readonly<Record<string, string | null>> = {
      "mountvol.exe": "Possible values for VolumeName along with current mount points are:\r\n\r\n    \\\\?\\Volume{90f140b6}\\\r\n        C:\\\r\n        C:\\mount\\\r\n\r\n"
        + "    \\\\?\\Volume{3b335bdb}\\\r\n        R:\\\r\n\r\n    \\\\?\\Volume{5b402b06}\\\r\n        *** NO MOUNT POINTS ***\r\n",
      "net.exe use": "Status       Local     Remote                    Network\r\n\r\n-----\r\nOK           Q:        \\\\localhost\\C$            Microsoft Windows Network\r\n"
        + "Unavailable  T:        \\\\192.0.2.1\\my plans      Microsoft Windows Network\r\nOK                     \\\\files\\IPC$              Microsoft Windows Network\r\n",
      "net.exe use Q:": "Local name        Q:\r\nRemote name       \\\\localhost\\C$\r\nResource type     Disk\r\n",
      "net.exe use T:": "Local name        T:\r\nRemote name       \\\\192.0.2.1\\my plans\r\nResource type     Disk\r\n",
      "subst.exe": "S:\\: => C:\\Windows\r\nU:\\: => UNC\\files\\plans\\old\r\n",
      ...changed
    };
    return new DriveTargets((file, args, options) => {
      const answer = answers[[file.slice(file.lastIndexOf("\\") + 1), ...args].join(" ")] ?? null;
      if (answer === "silent")
        return DriveTargetsTests.untilEndedAsync(options);
      return Object.isNull(answer) ? Promise.reject(new Error("refused")) : Promise.resolve(answer);
    }, "C:\\Windows", limit);
  }

  private static printing(substituted: string, mapped: string): DriveTargets {
    return new DriveTargets(file => Promise.resolve(file.endsWith("subst.exe") ? substituted : mapped));
  }

  private static untilEndedAsync(options: ExecFileOptionsWithStringEncoding): Promise<string> {
    return new Promise((_, reject) => options.signal?.addEventListener("abort", () => reject(new Error("ended")), { once: true }));
  }
}
