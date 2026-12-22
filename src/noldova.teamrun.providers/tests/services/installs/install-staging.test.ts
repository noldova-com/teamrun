/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { InstallStaging } from "@noldova/teamrun.providers";

import { LeftStagingFolders } from "../../fixtures/left-staging-folders.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class InstallStagingTests {
  @TestMethod
  public opensAFreshStagingFolderRemovingTheOnesAStoppedInstallLeftAndKeepingTheRest(): void {
    using directory = new TemporaryDirectory();
    mkdirSync(directory.resolve(".teamrun-staging-left", "1.3.0"), { recursive: true });
    writeFileSync(directory.resolve(".teamrun-staging-file"), "left");
    mkdirSync(directory.resolve(".staging-other", "kept"), { recursive: true });
    mkdirSync(directory.resolve("1.3.0"));

    const staging = InstallStaging.open(directory.path);

    Assert.areEqual(directory.path, dirname(staging));
    Assert.isTrue(basename(staging).startsWith(".teamrun-staging-"), staging);
    Assert.areEqual([".staging-other", "1.3.0", basename(staging)].sort().join(","), readdirSync(directory.path).sort().join(","));
    Assert.isTrue(existsSync(directory.resolve(".staging-other", "kept")));
    Assert.areEqual(0, readdirSync(staging).length);
    writeFileSync(join(staging, "download"), "data");
    InstallStaging.close(staging);
    Assert.isFalse(existsSync(staging));
    Assert.areEqual(".staging-other,1.3.0", readdirSync(directory.path).sort().join(","));
  }

  @TestMethod
  public sweepsTheStagingFoldersAStoppedInstallLeftWithoutOpeningANewOneAndCreatesOneApart(): void {
    using directory = new TemporaryDirectory();
    mkdirSync(directory.resolve(".teamrun-staging-left"));
    mkdirSync(directory.resolve(".staging-other"));
    mkdirSync(directory.resolve("1.3.0"));

    InstallStaging.sweep(directory.path);
    const swept = readdirSync(directory.path).sort().join(",");
    InstallStaging.sweep(directory.resolve("missing"));
    const staging = InstallStaging.create(directory.resolve("tools"));

    Assert.areEqual(".staging-other,1.3.0", swept);
    Assert.isFalse(existsSync(directory.resolve("missing")));
    Assert.areEqual(directory.resolve("tools"), dirname(staging));
    Assert.isTrue(basename(staging).startsWith(".teamrun-staging-") && existsSync(staging), staging);
  }

  @TestMethod
  public sweepsTheStagingFoldersAStoppedInstallLeftButThoseThatHoldWhatItKeeps(): void {
    using directory = new TemporaryDirectory();
    mkdirSync(directory.resolve(".teamrun-staging-kept", "previous"), { recursive: true });
    mkdirSync(directory.resolve(".teamrun-staging-left", "download"), { recursive: true });
    mkdirSync(directory.resolve("1.3.0"));

    InstallStaging.sweepKeeping(directory.path, "previous");
    const swept = readdirSync(directory.path).sort().join(",");
    InstallStaging.sweepKeeping(directory.resolve("missing"), "previous");

    Assert.areEqual(".teamrun-staging-kept,1.3.0", swept);
    Assert.isTrue(existsSync(directory.resolve(".teamrun-staging-kept", "previous")));
    Assert.isFalse(existsSync(directory.resolve("missing")));
  }

  @TestMethod
  public tidiesEveryStagingFolderAfterAnInstallAndNeverThrowsWhenItCant(): void {
    using directory = new TemporaryDirectory();
    mkdirSync(directory.resolve(".teamrun-staging-kept", "previous"), { recursive: true });
    mkdirSync(directory.resolve("1.3.0"));
    writeFileSync(directory.resolve("file"), "not a folder");

    InstallStaging.tidy(directory.path);
    const tidied = readdirSync(directory.path).sort().join(",");
    InstallStaging.tidy(directory.resolve("file"));

    Assert.areEqual("1.3.0,file", tidied);
    Assert.areEqual("not a folder", readFileSync(directory.resolve("file"), "utf8"));
  }

  @TestMethod
  public async removesTheOtherStagingFoldersBesideOneItCantRemoveInEveryWay(): Promise<void> {
    if (!LeftStagingFolders.canHold)
      return;
    using directory = new TemporaryDirectory();
    const ways = new Map<string, (path: string) => void>([
      ["open", t => InstallStaging.close(InstallStaging.open(t))],
      ["sweep", t => InstallStaging.sweep(t)],
      ["sweepKeeping", t => InstallStaging.sweepKeeping(t, "previous")],
      ["tidy", t => InstallStaging.tidy(t)],
      ["close", t => readdirSync(t).forEach(name => InstallStaging.close(join(t, name)))]
    ]);

    for (const [name, remove] of ways) {
      await using left = await LeftStagingFolders.leaveAsync(directory.resolve(name));

      remove(directory.resolve(name));

      Assert.areEqual(LeftStagingFolders.held, left.names, name);
    }
  }

  @TestMethod
  public async discardsAFolderByMovingItToAStagingNameFirst(): Promise<void> {
    using directory = new TemporaryDirectory();
    mkdirSync(directory.resolve("1.3.0", "bin"), { recursive: true });
    mkdirSync(directory.resolve("1.4.0"));
    const moved: string[] = [];

    await InstallStaging.discardAsync(directory.path, "1.3.0", async (from, to) => {
      renameSync(from, to);
      moved.push(from, ...readdirSync(directory.path).map(t => t.startsWith(".teamrun-staging-") ? "staging" : t).sort());
    });
    await Assert.throwsAsync(() => InstallStaging.discardAsync(directory.path, "1.4.0", () => Promise.reject(new Error("held"))), Error);

    Assert.areEqual([directory.resolve("1.3.0"), "1.4.0", "staging"].join(","), moved.join(","));
    Assert.areEqual("1.4.0", readdirSync(directory.path).join(","));
  }

  @TestMethod
  public async sweepsTheStagingFoldersWithoutBlockingAndNeverRejects(): Promise<void> {
    using directory = new TemporaryDirectory();
    mkdirSync(directory.resolve(".teamrun-staging-left", "1.3.0"), { recursive: true });
    mkdirSync(directory.resolve("1.3.0"));

    await InstallStaging.sweepAsync(directory.path);
    await InstallStaging.sweepAsync(directory.resolve("missing"));

    Assert.areEqual("1.3.0", readdirSync(directory.path).join(","));
  }

  @TestMethod
  public throwsTheReasonForAFolderThatCantBeWrittenWithTheErrorAsItsCauseAndAnyOtherErrorAsItIs(): void {
    for (const code of ["EACCES", "EPERM", "EROFS"]) {
      const refused = Object.assign(new Error(code), { code });
      const failure = Assert.throws(() => InstallStaging.writing("unwritable", () => {
        throw refused;
      }), Error);
      Assert.areEqual("unwritable", failure.message, code);
      Assert.areEqual(refused, failure.cause, code);
    }
    const other = Object.assign(new Error("ENOSPC"), { code: "ENOSPC" });

    Assert.areEqual(other, Assert.throws(() => InstallStaging.writing("unwritable", () => {
      throw other;
    }), Error));
    Assert.areEqual(7, InstallStaging.writing("unwritable", () => 7));
  }

  @TestMethod
  public createsTheFolderItStagesInWhenItIsMissing(): void {
    using directory = new TemporaryDirectory();

    const staging = InstallStaging.open(directory.resolve("tools", "claude"));

    Assert.areEqual(directory.resolve("tools", "claude"), dirname(staging));
    Assert.isTrue(existsSync(staging));
  }
}
