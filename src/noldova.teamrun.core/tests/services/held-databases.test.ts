/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { linkSync, mkdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { Assert, Skip, TestClass, TestMethod } from "@noldova/context.testing";
import {
  AttachmentStore, ChatFolders, CommandWrites, FolderCheckTimings, FolderProbe, HeldDatabaseException, HeldDatabases, ImageSizeReader, PictureFile,
  ProjectImageReader, Resources
} from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { AttachmentInput, MessageAttachment } from "@noldova/teamrun.protocol";

import { DatabaseLock } from "../fixtures/database-lock.fixture.js";
import { HeldFolderStat } from "../fixtures/held-folder-stat.fixture.js";
import { LinkRights } from "../fixtures/link-rights.fixture.js";
import { TemporaryDataDirectory } from "../fixtures/temporary-data-directory.fixture.js";

const makesLinks = LinkRights.canMakeFileLinks() ? (): void => undefined : Skip(LinkRights.missing);
const locksByProcess = process.platform === "win32" ? Skip("Windows keeps a file's locks per open file, not per process.") : (): void => undefined;

@TestClass
export class HeldDatabasesTests {
  private static readonly png: Buffer = Buffer.concat([Buffer.from("89504e470d0a1a0a0000000d49484452000000020000000300", "hex"), Buffer.alloc(8)]);

  @TestMethod
  public async knowsADatabaseAndTheFilesBesideItByAnyNameUntilItIsDisposed(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const database = join(directory.path, "app.sqlite");
    const other = join(directory.path, "app.sqlite-notes");
    const linked = join(directory.path, "photo.png");
    const sides = ["-wal", "-shm", "-journal"].map(t => `${database}${t}`);
    for (const file of [database, ...sides, other])
      writeFileSync(file, "a");
    linkSync(database, linked);
    const paths = [database, ...sides, linked, other, join(directory.path, "gone"), directory.path];
    const held = new HeldDatabases(() => [database, join(directory.path, "later.sqlite")]);

    const during = paths.map(t => HeldDatabases.includes(t)).join();
    const waited = (await Promise.all(paths.map(t => HeldDatabases.includesAsync(t)))).join();
    writeFileSync(join(directory.path, "later.sqlite"), "a");
    const later = HeldDatabases.includes(join(directory.path, "later.sqlite"));
    held[Symbol.dispose]();

    Assert.areEqual("true,true,true,true,true,false,false,false", during);
    Assert.areEqual(during, waited);
    Assert.isTrue(later);
    Assert.areEqual(paths.map(() => "false").join(), paths.map(t => HeldDatabases.includes(t)).join());
  }

  @TestMethod
  @makesLinks
  public async knowsADatabaseThroughASymbolicLink(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const database = join(directory.path, "app.sqlite");
    const link = join(directory.path, "photo.png");
    writeFileSync(database, "a");
    symlinkSync(database, link);
    using _ = new HeldDatabases(() => [database]);

    Assert.isTrue(HeldDatabases.includes(link));
    Assert.isTrue(await HeldDatabases.includesAsync(link));
  }

  @TestMethod
  public async findsTheFirstHeldPathOfAnyListAndRefusesIt(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const first = join(directory.path, "a.sqlite");
    const second = join(directory.path, "b.sqlite");
    const free = join(directory.path, "c.sqlite");
    for (const file of [first, second, free])
      writeFileSync(file, "a");
    using _ = new HeldDatabases(() => [first]);
    using __ = new HeldDatabases(() => [second]);

    HeldDatabases.refuse(free);

    Assert.areEqual(second, await HeldDatabases.findInAsync([free, second, first]));
    Assert.isNull(await HeldDatabases.findInAsync([free]));
    Assert.areEqual(Resources.heldDatabaseRefused, Assert.throws(() => HeldDatabases.refuse(first), HeldDatabaseException).message);
  }

  @TestMethod
  public async leavesAHeldFileUnopenedInEveryReaderAndReadsItAsBeforeOnceItIsReleased(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const file = join(new ChatFolders(directory.path).prepare("c1"), "app.sqlite");
    writeFileSync(file, HeldDatabasesTests.png);
    const held = new HeldDatabases(() => [file]);

    const during = await HeldDatabasesTests.answersAsync(directory.path, file);
    held[Symbol.dispose]();
    const after = await HeldDatabasesTests.answersAsync(directory.path, file);

    Assert.areEqual([
      "picture true none", "size none", "image The file is not a PNG, JPEG, GIF, WebP or SVG image.", "lines none", "prepared The file can't be read.",
      "loaded The attachment's file is gone or changed since it was saved.", `copied ${Resources.heldDatabaseRefused}`
    ].join("\n"), during);
    Assert.areEqual(["picture true 2x3", "size 2x3", "image 33", "lines none", "prepared 33", "loaded 33", "copied true"].join("\n"), after);
  }

  @TestMethod
  public async givesALinkedTextFilesLinesOnlyWhileItIsntHeld(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const file = join(directory.path, "app.sqlite");
    writeFileSync(file, "words");
    const held = new HeldDatabases(() => [file]);

    const during = await HeldDatabasesTests.probe().readLinkedFileAsync(file, directory.path);
    held[Symbol.dispose]();
    const after = await HeldDatabasesTests.probe().readLinkedFileAsync(file, directory.path);

    Assert.areEqual("app.sqlite none,app.sqlite words", [during, after].map(t => `${t?.name} ${t?.lines ?? "none"}`).join());
  }

  @TestMethod
  public namesACommandsWriteToAHeldFileWithoutItsText(): void {
    using directory = new TemporaryDataDirectory();
    const root = join(directory.path, "repo");
    mkdirSync(root);
    const database = join(directory.path, "app.sqlite");
    const notes = join(directory.path, "notes.txt");
    writeFileSync(database, "a\n");
    writeFileSync(notes, "a\n");
    using _ = new HeldDatabases(() => [database]);
    const writes = new CommandWrites(root, Date.now());

    writes.note({ writes: [database, notes], unnamedWrites: [] });
    writeFileSync(database, "secret\n");
    writeFileSync(notes, "shown\n");
    const { changes } = writes.changesSince(() => false);

    Assert.areEqual("app.sqlite:update:none,notes.txt:update:+shown",
      changes.map(t => `${basename(t.path)}:${t.kind}:${t.diff?.split("\n").at(-1) ?? "none"}`).join());
  }

  @TestMethod
  @locksByProcess
  public async keepsAnOpenDatabasesLockThroughEveryReader(): Promise<void> {
    using directory = new TemporaryDataDirectory();
    const file = join(new ChatFolders(directory.path).prepare("c1"), "app.sqlite");
    using database = new DatabaseSync(file);
    database.exec("PRAGMA journal_mode = WAL; CREATE TABLE notes (id INTEGER); INSERT INTO notes VALUES (1);");
    using _ = new HeldDatabases(() => [file]);
    const writes = new CommandWrites(join(directory.path, "repo"), Date.now());
    const before = DatabaseLock.stateOf(file);

    await HeldDatabasesTests.answersAsync(directory.path, file);
    writes.note({ writes: [file], unnamedWrites: [] });
    const after = DatabaseLock.stateOf(file);
    readFileSync(file);

    Assert.areEqual("held,held,free", [before, after, DatabaseLock.stateOf(file)].join());
  }

  private static async answersAsync(dataFolder: string, file: string): Promise<string> {
    const chatFolder = dirname(file);
    const attachments = new AttachmentStore(dataFolder);
    const attached = join(dataFolder, Resources.attachmentsDirectoryName, "linked.bin");
    mkdirSync(dirname(attached), { recursive: true });
    if (!statSync(attached, { throwIfNoEntry: false })?.isFile())
      linkSync(file, attached);
    const { size } = statSync(file);
    const picture = await PictureFile.readAsync(file, chatFolder);
    const header = ImageSizeReader.readFile(file);
    const linked = await HeldDatabasesTests.probe().readLinkedFileAsync(file, chatFolder);
    return [
      `picture ${picture.isFound} ${Object.isNull(picture.size) ? "none" : `${picture.size.width}x${picture.size.height}`}`,
      `size ${Object.isNull(header) ? "none" : `${header.width}x${header.height}`}`,
      await HeldDatabasesTests.outcomeAsync("image", async () => (await ProjectImageReader.readAsync(chatFolder, file)).size),
      `lines ${linked?.lines ?? "none"}`,
      await HeldDatabasesTests.outcomeAsync("prepared", async () =>
        attachments.prepare(new AttachmentInput("linked.bin", "application/octet-stream", null, attached)).size),
      await HeldDatabasesTests.outcomeAsync("loaded", async () =>
        attachments.load(new MessageAttachment("linked.bin", "application/octet-stream", size, attached)).length),
      await HeldDatabasesTests.outcomeAsync("copied", async () => {
        const target = join(dataFolder, "copied");
        await new ChatFolders(dataFolder).copyToAsync("c1", target, []);
        return statSync(join(target, basename(file))).isFile();
      })
    ].join("\n");
  }

  private static async outcomeAsync(name: string, readAsync: () => Promise<unknown>): Promise<string> {
    try {
      return `${name} ${String(await readAsync())}`;
    }
    catch (error) {
      return `${name} ${error instanceof Error ? error.message : String(error)}`;
    }
  }

  private static probe(): FolderProbe {
    return new FolderProbe(new HeldFolderStat().statAsync, new FolderCheckTimings(1_000, 500), new ManualTimer());
  }
}
