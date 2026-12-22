/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFileSync } from "node:child_process";
import fs, { mkdirSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { mock } from "node:test";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { FileWithin, PictureFile, type PictureRead } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class PictureFileTests {
  private static readonly png: Buffer = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452000000020000000300", "hex"), Buffer.alloc(8)]);

  @TestMethod
  public async readsAPicturesSizeInItsFolderAlsoThroughALinkThatStaysInside(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const root = PictureFileTests.folder(directory, "chat");
    writeFileSync(join(root, "sun.png"), PictureFileTests.png);
    writeFileSync(join(root, "fake.png"), "not an image");
    symlinkSync(root, join(root, "self"), "junction");

    const read = await Promise.all([join(root, "sun.png"), join(root, "self", "sun.png"), join(root, "fake.png")].map(t => PictureFile.readAsync(t, root)));

    Assert.areEqual("true 2x3,true 2x3,true none", read.map(t => PictureFileTests.describe(t)).join());
  }

  @TestMethod
  public async opensNoFileOutsideItsFolderWhetherByItsPathParentSegmentsOrALink(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const root = PictureFileTests.folder(directory, "chat");
    const outside = PictureFileTests.folder(directory, "outside");
    writeFileSync(join(outside, "secret.png"), PictureFileTests.png);
    writeFileSync(join(root, "sun.png"), PictureFileTests.png);
    symlinkSync(outside, join(root, "linked"), "junction");
    const paths = [join(outside, "secret.png"), `${root}/../outside/secret.png`, join(root, "linked", "secret.png"), join(root, "gone.png"), join(root, "linked")];
    const opened: string[] = [];
    const original = fs.promises.open;
    const open = mock.method(fs.promises, "open", (...args: Parameters<typeof original>) => {
      opened.push(String(args[0]));
      return original(...args);
    });
    syncBuiltinESMExports();
    const read: PictureRead[] = [];

    try {
      for (const path of [...paths, join(root, "sun.png")])
        read.push(await PictureFile.readAsync(path, root));
    }
    finally {
      open.mock.restore();
      syncBuiltinESMExports();
    }

    Assert.areEqual([...paths.map(() => "false none"), "true 2x3"].join(), read.map(t => PictureFileTests.describe(t)).join());
    Assert.areEqual(join(realpathSync(root), "sun.png"), opened.join());
  }

  @TestMethod
  public async passesOverAFolderAndANamedPipe(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const root = PictureFileTests.folder(directory, "chat");
    mkdirSync(join(root, "folder.png"));
    const paths = [join(root, "folder.png")];
    if (process.platform !== "win32") {
      paths.push(join(root, "pipe.png"));
      execFileSync("mkfifo", [join(root, "pipe.png")]);
    }

    const read = await Promise.all(paths.map(t => PictureFile.readAsync(t, root)));

    Assert.areEqual(paths.map(() => "false none").join(), read.map(t => PictureFileTests.describe(t)).join());
  }

  @TestMethod
  public async givesNoSizeWhenThePathLeadsElsewhereOrTheFileIsGoneOnceItWasFound(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const root = PictureFileTests.folder(directory, "chat");
    const [sun, gone] = [join(root, "sun.png"), join(root, "gone.png")];
    writeFileSync(sun, PictureFileTests.png);
    const answers = [sun, null, gone];
    const find = mock.method(FileWithin, "findAsync", () => Promise.resolve(answers.shift() ?? null));

    try {
      const read = [await PictureFile.readAsync(sun, root), await PictureFile.readAsync(gone, root)];

      Assert.areEqual("true none,true none", read.map(t => PictureFileTests.describe(t)).join());
    }
    finally {
      find.mock.restore();
    }
  }

  @TestMethod
  public async letsAFaultThatIsNoFileErrorPass(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const root = PictureFileTests.folder(directory, "chat");
    const sun = join(root, "sun.png");
    writeFileSync(sun, PictureFileTests.png);
    let calls = 0;
    const find = mock.method(FileWithin, "findAsync", () => calls++ === 0 ? Promise.resolve(sun) : Promise.reject(new RangeError("broken")));

    try {
      await Assert.throwsAsync(() => PictureFile.readAsync(sun, root), RangeError);
    }
    finally {
      find.mock.restore();
    }
    const lstat = mock.method(fs.promises, "lstat", () => Promise.reject(new RangeError("broken")));
    syncBuiltinESMExports();

    try {
      await Assert.throwsAsync(() => PictureFile.readAsync(sun, root), RangeError);
    }
    finally {
      lstat.mock.restore();
      syncBuiltinESMExports();
    }
  }

  private static folder(directory: TemporaryDataDirectory, name: string): string {
    const path = join(directory.path, name);
    mkdirSync(path);
    return path;
  }

  private static describe(read: PictureRead): string {
    return `${read.isFound} ${Object.isNull(read.size) ? "none" : `${read.size.width}x${read.size.height}`}`;
  }
}
