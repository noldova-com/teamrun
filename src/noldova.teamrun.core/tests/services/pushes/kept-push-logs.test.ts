/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { statSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { KeptPushLogs, PushLogFile } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class KeptPushLogsTests {
  private static readonly written: Date = new Date("2026-12-15T08:00:00Z");

  private static write(path: string, ...commits: readonly string[]): PushLogFile {
    writeFileSync(path, commits.map(t => `0000000000 ${t} Somebody <somebody@example.com> 1765785600 +0000\tupdate by push\n`).join(""));
    utimesSync(path, KeptPushLogsTests.written, KeptPushLogsTests.written);
    const { mtimeMs, size } = statSync(path);
    return new PushLogFile("origin", "one", path, mtimeMs, size, "1");
  }

  private static async commitsAsync(logs: KeptPushLogs, file: PushLogFile): Promise<string> {
    return (await logs.readAsync(file)).map(t => t.commit).join();
  }

  @TestMethod
  public async readsAFileAgainOnlyOnceItsTimeOrSizeChanged(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const path = join(folder.path, "one");
    const logs = new KeptPushLogs();
    const first = KeptPushLogsTests.write(path, "aaaaaa");

    const read = await KeptPushLogsTests.commitsAsync(logs, first);
    const same = await KeptPushLogsTests.commitsAsync(logs, KeptPushLogsTests.write(path, "bbbbbb"));
    const grown = KeptPushLogsTests.write(path, "bbbbbb", "cccccc");
    const longer = await KeptPushLogsTests.commitsAsync(logs, grown);

    Assert.areEqual("aaaaaa", read);
    Assert.areEqual("aaaaaa", same);
    Assert.areEqual("bbbbbb,cccccc", longer);
    Assert.areEqual(grown.size, logs.bytes);
  }

  @TestMethod
  public async keepsNoLogThatGrewAfterItsSizeWasTaken(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const path = join(folder.path, "one");
    const listed = KeptPushLogsTests.write(path, "aaaaaa");
    const logs = new KeptPushLogs(listed.size + 10);
    KeptPushLogsTests.write(path, "aaaaaa", "bbbbbb");

    const read = await KeptPushLogsTests.commitsAsync(logs, listed);

    Assert.areEqual("aaaaaa,bbbbbb", read);
    Assert.areEqual(0, logs.bytes);
  }

  @TestMethod
  public async keepsNoEmptyLogAndNoMoreLogsThanItsCount(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const logs = new KeptPushLogs(undefined, 2);
    const counts: number[] = [];

    for (const name of ["one", "two", "three"]) {
      await logs.readAsync(KeptPushLogsTests.write(join(folder.path, `${name}-empty`)));
      await logs.readAsync(KeptPushLogsTests.write(join(folder.path, name), "aaaaaa"));
      counts.push(logs.count);
    }

    Assert.areEqual("1,2,2", counts.join());
  }

  @TestMethod
  public async forgetsTheLogsItReadFirstPastItsLimitAndKeepsNoneLargerThanIt(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const one = KeptPushLogsTests.write(join(folder.path, "one"), "aaaaaa");
    const two = KeptPushLogsTests.write(join(folder.path, "two"), "aaaaaa");
    const three = KeptPushLogsTests.write(join(folder.path, "three"), "aaaaaa");
    const logs = new KeptPushLogs(two.size + three.size);

    for (const file of [one, two, three])
      await logs.readAsync(file);
    const kept = logs.bytes;
    for (const file of [one, two, three])
      KeptPushLogsTests.write(file.path, "bbbbbb");
    const commits = [await KeptPushLogsTests.commitsAsync(logs, three), await KeptPushLogsTests.commitsAsync(logs, two),
      await KeptPushLogsTests.commitsAsync(logs, one)];
    const large = KeptPushLogsTests.write(one.path, "cccccc", "dddddd", "eeeeee");

    Assert.areEqual(two.size + three.size, kept);
    Assert.areEqual("aaaaaa,aaaaaa,bbbbbb", commits.join());
    Assert.areEqual("cccccc,dddddd,eeeeee", await KeptPushLogsTests.commitsAsync(logs, large));
    Assert.areEqual(0, logs.bytes);
  }
}
