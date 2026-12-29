/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, rmSync, truncateSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Assert, Skip, TestClass, TestMethod } from "@noldova/context.testing";
import { FileMarks, HeldDatabases, Resources } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

const onWindows = process.platform === "win32" ? (): void => undefined : Skip("Only Windows reaches a share by a path.");

@TestClass
export class FileMarksTests {
  @TestMethod
  public async findsWhatHoldsSomethingElseNow(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    for (const name of ["same.txt", "changed.txt", "deleted.txt"])
      writeFileSync(join(folder.path, name), "first");
    const marks = await FileMarks.readAsync(folder.path, ["same.txt", "changed.txt", "deleted.txt", "never.txt", "later.txt"]);
    const before = await FileMarks.changedSinceAsync(folder.path, marks);

    writeFileSync(join(folder.path, "same.txt"), "first");
    writeFileSync(join(folder.path, "changed.txt"), "second");
    rmSync(join(folder.path, "deleted.txt"));
    writeFileSync(join(folder.path, "later.txt"), "");

    Assert.areEqual("", before.join());
    Assert.isNull(marks.get("never.txt"));
    Assert.areEqual("changed.txt,deleted.txt,later.txt", (await FileMarks.changedSinceAsync(folder.path, marks)).join());
  }

  @TestMethod
  public async countsWhatItCantReadAsChanged(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    mkdirSync(join(folder.path, "folder"));
    writeFileSync(join(folder.path, "app.sqlite"), "pages");
    using _ = new HeldDatabases(() => [join(folder.path, "app.sqlite")]);

    const marks = await FileMarks.readAsync(folder.path, ["folder", "app.sqlite", "with\0nothing"]);

    Assert.areEqual(Array(3).fill(Resources.unreadFileMark).join(), [...marks.values()].join());
    Assert.areEqual(3, (await FileMarks.changedSinceAsync(folder.path, marks)).length);
  }

  @TestMethod
  public async countsAFileAsChangedWhenReadingItFails(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    writeFileSync(join(folder.path, "cart.ts"), "one");
    using _ = new HeldDatabases(() => {
      throw new RangeError("The list can't be read.");
    });

    Assert.areEqual(Resources.unreadFileMark, (await FileMarks.readAsync(folder.path, ["cart.ts"])).get("cart.ts"));
  }

  @TestMethod
  @onWindows
  public async asksNoShareTheFolderIsntOn(): Promise<void> {
    using folder = new TemporaryDataDirectory();

    const marks = await FileMarks.readAsync(folder.path, ["\\\\elsewhere.invalid\\share\\cart.ts"]);

    Assert.areEqual(Resources.unreadFileMark, [...marks.values()].join());
  }

  @TestMethod
  public async stopsWhenItIsTold(): Promise<void> {
    using folder = new TemporaryDataDirectory();

    const error = await Assert.throwsAsync(() => FileMarks.readAsync(folder.path, ["a.txt"], AbortSignal.abort(new RangeError("stopped"))), RangeError);

    Assert.areEqual("stopped", error.message);
  }

  @TestMethod
  public async stopsInTheMiddleOfALargeFile(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const file = join(folder.path, "large.bin");
    writeFileSync(file, "");
    truncateSync(file, 128 * 1024 * 1024);
    const stop = new AbortController();
    using _ = new HeldDatabases(() => {
      setImmediate(() => setImmediate(() => stop.abort(new RangeError("stopped"))));
      return [];
    });

    const error = await Assert.throwsAsync(() => FileMarks.readAsync(folder.path, ["large.bin"], stop.signal), RangeError);

    Assert.areEqual("stopped", error.message);
  }
}
