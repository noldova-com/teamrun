/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { mock } from "node:test";

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { KnownDrive, KnownDrives, ToolPaths } from "@noldova/teamrun.core";

@TestClass
export class ToolPathsTests {
  @TestMethod
  @TestData("darwin")
  @TestData("linux")
  public givesEveryPathAsItIsOffWindowsAndReadsNoLink(platform: string): void {
    const read: string[] = [];
    const paths = new ToolPaths(["/repo"], platform, ToolPathsTests.links({}, read));

    Assert.areEqual("//server/share/a.txt|/repo/a.txt", ["//server/share/a.txt", "/repo/a.txt"].map(t => paths.reach(t)).join("|"));
    Assert.areEqual(0, read.length);
  }

  @TestMethod
  public tellsByItsTextWhetherAPathIsOnAFoldersShareAndReadsNoLinkAndNoFolder(): void {
    const read: string[] = [];
    const paths = new ToolPaths(["Z:\\work", "\\\\Server\\Share\\repo"], "win32", ToolPathsTests.links({}, read), t => {
      read.push(t);
      return "\\\\far\\share\\work";
    });
    const linux = new ToolPaths(["/repo"], "linux", ToolPathsTests.links({}, read));

    Assert.areEqual("true|true|false", ["\\\\server\\share\\other", "D:\\out", "\\\\far\\share\\other"].map(t => paths.isNear(t)).join("|"));
    Assert.isTrue(linux.isNear("//far/share/other"));
    Assert.areEqual(0, read.length);
  }

  @TestMethod
  @TestData("\\\\server\\share\\a.txt")
  @TestData("//server/share/a.txt")
  @TestData("\\\\?\\UNC\\server\\share\\a.txt")
  @TestData("\\\\.\\unc\\server\\share\\a.txt")
  @TestData("//?/UNC/server/share/a.txt")
  @TestData("\\\\?\\GLOBALROOT\\Device\\a.txt")
  public leavesANetworkPathAloneOnWindowsInEachOfItsForms(path: string): void {
    const read: string[] = [];

    Assert.isNull(new ToolPaths(["C:\\repo"], "win32", ToolPathsTests.links({}, read)).reach(path));
    Assert.areEqual(0, read.length);
  }

  @TestMethod
  @TestData("D:/out/a.txt", "D:\\out\\a.txt")
  @TestData("\\\\?\\D:\\out\\a.txt", "\\\\?\\D:\\out\\a.txt")
  @TestData("\\\\.\\d:\\a.txt", "\\\\.\\d:\\a.txt")
  @TestData("\\\\?\\Volume{1b3f}\\a.txt", "\\\\?\\Volume{1b3f}\\a.txt")
  public reachesAPathOfThisComputerOnWindows(path: string, reached: string): void {
    Assert.areEqual(reached, new ToolPaths(["C:\\repo"], "win32", ToolPathsTests.links({}), undefined, ToolPathsTests.drives({ D: null })).reach(path));
  }

  @TestMethod
  @TestData("\\\\Server\\Share\\repo")
  @TestData("\\\\?\\UNC\\Server\\Share\\repo")
  public reachesOnlyTheShareThatHoldsTheFolderWhateverItsCaseAndForm(root: string): void {
    const paths = new ToolPaths([root], "win32", ToolPathsTests.links({}), undefined, ToolPathsTests.drives({ C: null }));

    for (const path of ["\\\\server\\share\\repo\\a.txt", "//SERVER/share/other/a.txt", "\\\\?\\UNC\\server\\SHARE\\a.txt", "C:\\out\\a.txt"])
      Assert.isNotNull(paths.reach(path));
    for (const path of ["\\\\server\\other\\a.txt", "\\\\server2\\share\\a.txt", "\\\\?\\UNC\\server\\share\\..\\..\\other\\share\\a.txt"])
      Assert.isNull(paths.reach(path));
  }

  @TestMethod
  @TestData("Z:\\repo")
  @TestData("C:\\linked")
  public reachesTheShareThatTheFolderReallyLiesOnAndResolvesTheFolderOnce(root: string): void {
    const resolved: string[] = [];
    const paths = new ToolPaths([root], "win32", ToolPathsTests.links({ [`${root}\\up`]: "\\\\nas\\work\\up" }), t => {
      resolved.push(t);
      return "\\\\nas\\work\\repo";
    });

    Assert.areEqual(`${root}\\a.txt`, paths.reach(`${root}\\a.txt`));
    Assert.areEqual(0, resolved.length);
    Assert.areEqual("\\\\NAS\\Work\\repo\\a.txt", paths.reach("\\\\NAS\\Work\\repo\\a.txt"));
    Assert.areEqual("\\\\nas\\work\\up\\a.txt", paths.reach(`${root}\\up\\a.txt`));
    Assert.isNull(paths.reach("\\\\nas\\other\\a.txt"));
    Assert.areEqual(root, resolved.join("|"));
  }

  @TestMethod
  public reachesTheShareOfEachFolderAsWrittenAndAsItReallyLiesAndResolvesEachOnce(): void {
    const resolved: string[] = [];
    const paths = new ToolPaths(["C:\\repo", "\\\\nas\\docs\\notes", "Z:\\work"], "win32", ToolPathsTests.links({ "Z:\\work\\on": "\\\\nas\\docs" }), t => {
      resolved.push(t);
      return t === "Z:\\work" ? "\\\\files\\team\\work" : t;
    });

    Assert.areEqual("\\\\NAS\\Docs\\a.txt", paths.reach("\\\\NAS\\Docs\\a.txt"));
    Assert.areEqual("\\\\nas\\docs\\a.txt", paths.reach("Z:\\work\\on\\a.txt"));
    Assert.areEqual(0, resolved.length);
    Assert.areEqual("\\\\files\\team\\b.txt", paths.reach("\\\\files\\team\\b.txt"));
    Assert.isNull(paths.reach("\\\\files\\other\\a.txt"));
    Assert.isNull(paths.reach("\\\\other\\docs\\a.txt"));
    Assert.areEqual("C:\\repo|\\\\nas\\docs\\notes|Z:\\work", resolved.join("|"));
  }

  @TestMethod
  public comparesWithTheFolderAsWrittenWhenItCannotBeResolvedAndRethrowsAnyOtherFailure(): void {
    const missing = Object.assign(new Error("ENOENT: no such file or directory"), { code: "ENOENT", syscall: "realpath" });
    const failing = (error: Error): ToolPaths => new ToolPaths(["Z:\\repo"], "win32", ToolPathsTests.links({}), () => {
      throw error;
    });

    Assert.isNull(failing(missing).reach("\\\\nas\\work\\a.txt"));
    Assert.throws(() => failing(new TypeError("other")).reach("\\\\nas\\work\\a.txt"), TypeError);
  }

  @TestMethod
  public followsEachLinkItselfAndStopsBeforeOneThatLeadsToTheNetwork(): void {
    const read: string[] = [];
    const paths = new ToolPaths(["C:\\repo"], "win32", ToolPathsTests.links({
      "C:\\repo\\away": "\\\\server\\share\\d", "C:\\repo\\data": "D:\\data", "C:\\repo\\near": "sub\\real", "D:\\data\\on": "\\\\server\\share", "C:\\repo\\round": "round"
    }, read), undefined, ToolPathsTests.drives({ D: null }));

    Assert.isNull(paths.reach("C:\\repo\\away\\sub\\a.txt"));
    Assert.areEqual("C:\\repo\\away", read.join("|"));
    Assert.areEqual("D:\\data\\sub\\a.txt", paths.reach("C:\\repo\\data\\sub\\a.txt"));
    Assert.areEqual("C:\\repo\\sub\\real\\a.txt", paths.reach("C:\\repo\\near\\a.txt"));
    Assert.isNull(paths.reach("C:\\repo\\data\\on\\a.txt"));
    Assert.isNull(paths.reach("C:\\repo\\round\\a.txt"));
    Assert.isFalse(read.some(t => t.startsWith("\\\\")));
  }

  @TestMethod
  public trustsTheFolderItselfAndReadsEachFolderOnce(): void {
    const read: string[] = [];
    const paths = new ToolPaths(["C:\\work\\repo"], "win32", ToolPathsTests.links({ "C:\\work\\repo": "\\\\server\\share" }, read));

    Assert.areEqual("C:\\work\\repo\\sub\\a.txt", paths.reach("C:\\work\\repo\\sub\\a.txt"));
    Assert.areEqual("C:\\work\\repo\\sub\\b.txt", paths.reach("C:\\work\\repo\\sub\\b.txt"));
    Assert.areEqual("C:\\work\\repo\\sub|C:\\work\\repo\\sub\\a.txt|C:\\work\\repo\\sub\\b.txt", read.join("|"));
  }

  @TestMethod
  public leavesAPathItCannotReadAloneAndRethrowsAnyOtherFailure(): void {
    const refused = Object.assign(new Error("EPERM: operation not permitted"), { code: "EPERM", syscall: "lstat" });
    const failing = (error: Error): ToolPaths => new ToolPaths(["C:\\repo"], "win32", () => {
      throw error;
    });

    Assert.isNull(failing(refused).reach("C:\\repo\\a.txt"));
    Assert.throws(() => failing(new TypeError("other")).reach("C:\\repo\\a.txt"), TypeError);
    Assert.isNull(new ToolPaths(["C:\\repo"], "win32").reach("C:\\repo\\bad\0name.txt"));
  }

  @TestMethod
  public readsALinksTargetFromTheDisk(): void {
    const links = ["C:\\repo\\link"];
    const entries = mock.method(fs, "lstatSync", (path: string) => path.endsWith("gone") ? undefined : { isSymbolicLink: () => links.includes(path) });
    const targets = mock.method(fs, "readlinkSync", () => "D:\\data");
    syncBuiltinESMExports();
    try {
      const paths = new ToolPaths(["C:\\repo"], "win32", undefined, undefined, ToolPathsTests.drives({ D: null }));
      Assert.areEqual("D:\\data\\a.txt|C:\\repo\\gone", ["C:\\repo\\link\\a.txt", "C:\\repo\\gone"].map(t => paths.reach(t)).join("|"));
    }
    finally {
      entries.mock.restore();
      targets.mock.restore();
      syncBuiltinESMExports();
    }
  }

  @TestMethod
  @TestData("Z:\\plans\\a.txt", "\\\\files\\plans")
  @TestData("z:/a.txt", "\\\\files\\plans\\old")
  @TestData("\\\\?\\Z:\\a.txt", "\\\\files\\plans")
  @TestData("Z:\\a.txt", "Y:\\")
  @TestData("X:\\a.txt", null)
  @TestData("C:\\repo\\on\\a.txt", "\\\\files\\plans")
  public leavesAPathAloneOnADriveThatLeadsToAnotherShareOrIsNotKnown(path: string, target: string | null): void {
    const read: string[] = [];
    const paths = new ToolPaths(["C:\\repo"], "win32", ToolPathsTests.links({ "C:\\repo\\on": "Z:\\plans" }, read), undefined,
      ToolPathsTests.drives({ Y: "\\\\files\\plans", Z: target }));

    Assert.isNull(paths.reach(path));
    Assert.areEqual(path.startsWith("C:") ? "C:\\repo\\on" : "", read.join("|"));
  }

  @TestMethod
  @TestData("Z:\\notes\\a.txt", "\\\\nas\\docs", "\\\\nas\\docs\\notes\\a.txt")
  @TestData("Z:\\a.txt", "\\\\files\\team\\work", "\\\\files\\team\\work\\a.txt")
  @TestData("Z:\\a.txt", "C:\\repo\\sub", "C:\\repo\\sub\\a.txt")
  @TestData("Z:\\", "C:\\out", "C:\\out")
  public reachesAPathOnADriveThatLeadsToAShareOfTheFoldersOrToThisComputer(path: string, target: string, reached: string): void {
    const paths = new ToolPaths(["C:\\repo", "\\\\nas\\docs\\site", "W:\\work"], "win32", ToolPathsTests.links({}),
      t => t === "W:\\work" ? "\\\\files\\team\\work" : t, ToolPathsTests.drives({ Z: target }));

    Assert.areEqual(reached, paths.reach(path));
  }

  @TestMethod
  public trustsADriveOneOfTheFoldersIsOnWithoutAskingWhereItLeads(): void {
    const asked: string[] = [];
    const paths = new ToolPaths(["Z:\\work", "\\\\nas\\docs"], "win32", ToolPathsTests.links({}), undefined, t => {
      asked.push(t);
      return null;
    });

    Assert.areEqual("Z:\\other\\a.txt|z:\\a.txt|\\\\nas\\docs\\a.txt", ["Z:\\other\\a.txt", "z:\\a.txt", "\\\\nas\\docs\\a.txt"].map(t => paths.reach(t)).join("|"));
    Assert.areEqual(0, asked.length);
    Assert.areEqual("null|null|X", ["Z:\\a", "\\\\far\\share", "x:\\a"].map(t => String(paths.otherDriveOf(t))).join("|"));
  }

  @TestMethod
  public asksTheRuntimesKnownDrivesByDefault(): void {
    const known = mock.method(KnownDrives.shared, "find", (letter: string) => letter === "D" ? new KnownDrive(null) : null);
    try {
      const paths = new ToolPaths(["C:\\repo"], "win32", ToolPathsTests.links({}));

      Assert.areEqual("D:\\a.txt|null", ["D:\\a.txt", "E:\\a.txt"].map(t => String(paths.reach(t))).join("|"));
    }
    finally {
      known.mock.restore();
    }
  }

  @TestMethod
  public leavesDrivesThatStandForEachOtherAlone(): void {
    const paths = new ToolPaths(["C:\\repo"], "win32", ToolPathsTests.links({}), undefined, ToolPathsTests.drives({ Y: "Z:\\", Z: "Y:\\" }));

    Assert.isNull(paths.reach("Z:\\a.txt"));
  }

  private static drives(targets: Readonly<Record<string, string | null>>): (letter: string) => KnownDrive | null {
    return letter => {
      const target = targets[letter];
      return Object.isUndefined(target) ? null : new KnownDrive(target);
    };
  }

  private static links(targets: Readonly<Record<string, string>>, read: string[] = []): (path: string) => string | null {
    return path => {
      read.push(path);
      return targets[path] ?? null;
    };
  }
}
