/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";
import { type BigIntStats, mkdirSync, rmSync, symlinkSync, truncateSync, unlinkSync, writeFileSync } from "node:fs";
import { type FileHandle, open } from "node:fs/promises";
import { join } from "node:path";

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
    writeFileSync(file, "same");
    const prototype = await FileMarksTests.handlePrototypeAsync(file);
    const read: (this: FileHandle, ...values: unknown[]) => unknown = Reflect.get(prototype, "read");
    Reflect.set(prototype, "read", function (this: FileHandle, buffer: Buffer, offset: number, length: number, position: number | null): unknown {
      return read.call(this, buffer, offset, Math.min(length, 2), position);
    });
    try {
      const marks = [await FileMarks.readAsync(folder.path, ["cart.ts"])];
      writeFileSync(file, "sand");
      marks.push(await FileMarks.readAsync(folder.path, ["cart.ts"]));

      Assert.areEqual(["same", "sand"].map(t => FileMarksTests.markOf(t)).join(), marks.map(t => t.get("cart.ts")).join());
    }
    finally {
      Reflect.set(prototype, "read", read);
    }
  }

  @TestMethod
  public async readsNoFileThatIsAnotherOnceItIsOpen(): Promise<void> {
    using folder = new TemporaryDataDirectory();
    writeFileSync(join(folder.path, "cart.ts"), "one");
    const prototype = await FileMarksTests.handlePrototypeAsync(join(folder.path, "cart.ts"));
    const statAsync: (this: FileHandle, ...values: unknown[]) => Promise<BigIntStats> = Reflect.get(prototype, "stat");
    Reflect.set(prototype, "stat", async function (this: FileHandle, ...values: unknown[]): Promise<BigIntStats> {
      const found = await statAsync.apply(this, values);
      found.ino += 1n;
      return found;
    });
    try {
      Assert.areEqual(Resources.unreadFileMark, (await FileMarks.readAsync(folder.path, ["cart.ts"])).get("cart.ts"));
    }
    finally {
      Reflect.set(prototype, "stat", statAsync);
    }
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

  private static async handlePrototypeAsync(file: string): Promise<object> {
    const handle = await open(file);
    await handle.close();
    return Reflect.getPrototypeOf(handle) ?? handle;
  }

  private static markOf(text: string): string {
    return createHash(Resources.keyDigestAlgorithm).update(text).digest("base64");
  }
}
