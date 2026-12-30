/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";
import fs, { mkdirSync, rmSync, symlinkSync, truncateSync, unlinkSync, writeFileSync } from "node:fs";
import type { FileHandle } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { mock } from "node:test";

import { Assert, Skip, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { FileMarks, HeldDatabases, Resources } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

const whereLinksAreFollowedLate = process.platform === "win32" ? Skip("Windows follows a path's links before it looks at the file.") : (): void => undefined;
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

    Assert.areEqual([Resources.noFileMark, Resources.unreadFileMark, Resources.unreadFileMark].join(), [...marks.values()].join());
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
  public async readsSeveralFilesAtOnceAndKeepsTheirOrder(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const names = Array.from({ length: Resources.filesMarkedAtOnce * 2 }, (_, index) => `part-${index}.ts`);
    for (const name of names)
      writeFileSync(join(folder.path, name), name);
    const { signal } = new AbortController();
    let begun = 0;
    signal.throwIfAborted = (): void => {
      begun++;
    };

    const reading = FileMarks.readAsync(folder.path, names, signal);
    const atOnce = begun;
    const marks = await reading;

    Assert.areEqual(Resources.filesMarkedAtOnce, atOnce);
    Assert.areEqual(names.map(t => `${t} ${FileMarksTests.markOf(t)}`).join(), [...marks].map(([path, mark]) => `${path} ${mark}`).join());
  }

  @TestMethod
  @TestData(-1)
  @TestData(0)
  @TestData(1)
  public async marksAFileOfAnySizeByAllItHolds(more: number): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const text = "a".repeat(Resources.markedFileReadLength + more);
    writeFileSync(join(folder.path, "large.txt"), text);

    Assert.areEqual(FileMarksTests.markOf(text), (await FileMarks.readAsync(folder.path, ["large.txt"])).get("large.txt"));
  }

  @TestMethod
  public async readsAFileToItsEndWhenEachReadBringsLess(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const file = join(folder.path, "cart.ts");
    const marks: ReadonlyMap<string, string | null>[] = [];

    await FileMarksTests.whileOpenedAsync(handle => {
      const read = handle.read.bind(handle);
      Object.defineProperty(handle, "read", {
        value: (buffer: Buffer, offset: number, length: number, position: number | null) => read(buffer, offset, Math.min(length, 2), position)
      });
    }, async () => {
      for (const text of ["same", "sand"]) {
        writeFileSync(file, text);
        marks.push(await FileMarks.readAsync(folder.path, ["cart.ts"]));
      }
    });

    Assert.areEqual(["same", "sand"].map(t => FileMarksTests.markOf(t)).join(), marks.map(t => t.get("cart.ts")).join());
  }

  @TestMethod
  public async readsNoFileThatIsAnotherOnceItIsOpen(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    writeFileSync(join(folder.path, "cart.ts"), "one");
    const marks: ReadonlyMap<string, string | null>[] = [];

    await FileMarksTests.whileOpenedAsync(handle => {
      const statAsync = handle.stat.bind(handle);
      Object.defineProperty(handle, "stat", {
        value: async () => {
          const found = await statAsync({ bigint: true });
          found.ino += 1n;
          return found;
        }
      });
    }, async () => {
      marks.push(await FileMarks.readAsync(folder.path, ["cart.ts"]));
    });

    Assert.areEqual(Resources.unreadFileMark, marks[0]?.get("cart.ts"));
  }

  @TestMethod
  @whereLinksAreFollowedLate
  public async readsNoFileThatTookTheOnesPlaceWhileItWasOpened(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    const [link, one, two] = [join(folder.path, "shop"), join(folder.path, "one"), join(folder.path, "two")];
    for (const place of [one, two]) {
      mkdirSync(place);
      writeFileSync(join(place, "cart.ts"), place);
    }
    symlinkSync(one, link, "junction");
    let isReplaced = false;
    using _ = new HeldDatabases(() => {
      if (!isReplaced) {
        unlinkSync(link);
        symlinkSync(two, link, "junction");
      }
      isReplaced = true;
      return [];
    });

    const marks = [await FileMarks.readAsync(folder.path, ["shop/cart.ts"]), await FileMarks.readAsync(folder.path, ["shop/cart.ts"])];

    Assert.areEqual(`${Resources.unreadFileMark} ${FileMarksTests.markOf(two)}`, marks.map(t => t.get("shop/cart.ts")).join(" "));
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

  private static async whileOpenedAsync(change: (handle: FileHandle) => void, action: () => Promise<void>): Promise<void> {
    const openAsync = fs.promises.open;
    const mocked = mock.method(fs.promises, "open", async (...values: Parameters<typeof openAsync>) => {
      const handle = await openAsync(...values);
      change(handle);
      return handle;
    });
    syncBuiltinESMExports();
    try {
      await action();
    }
    finally {
      mocked.mock.restore();
      syncBuiltinESMExports();
    }
  }

  private static markOf(text: string): string {
    return createHash(Resources.keyDigestAlgorithm).update(text).digest("base64");
  }
}
