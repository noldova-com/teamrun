/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash, pbkdf2 } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { Writable } from "node:stream";
import { promisify } from "node:util";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ReleaseDownload, ReleaseFile, ReleaseSourceException, Resources } from "@noldova/teamrun.providers";

import { LocalHttpServer } from "../../fixtures/local-http-server.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

const body = Buffer.from("a release's program");
const sha256 = createHash("sha256").update(body).digest("hex");

@TestClass
export class ReleaseDownloadTests {
  @TestMethod
  public savesAFileOfAPublishedSizeOfTheSizeTheServerSendsOrOfNoSizeCheckingItsSha256(): Promise<void> {
    return ReleaseDownloadTests.withServer(async (server, directory) => {
      server.serve("/unsized", body, 200, false);
      const cases: readonly SavedSizeCase[] = [
        new SavedSizeCase("published size", "/program", body.length),
        new SavedSizeCase("server's size", "/program", null),
        new SavedSizeCase("no size", "/unsized", null)
      ];
      for (const test of cases) {
        const progress: number[][] = [];
        const path = directory.resolve(`program${test.file.slice(1)}-${test.bytes}`);

        await ReleaseDownload.save(new ReleaseFile(server.url(test.file), sha256, test.bytes), path, "Claude Code",
          (received, total) => progress.push([received, total]), new AbortController().signal);

        Assert.areEqual(body.toString(), readFileSync(path, "utf8"), test.name);
        Assert.areEqual(JSON.stringify([body.length, body.length]), JSON.stringify(progress.at(-1)), test.name);
      }
      Assert.areEqual("/program identity,/program identity,/unsized identity", server.requests.join(","));
    });
  }

  @TestMethod
  public refusesADownloadThatFailsItsChecksOrIsntThere(): Promise<void> {
    return ReleaseDownloadTests.withServer(async (server, directory) => {
      const cases: readonly RefusedFileCase[] = [
        new RefusedFileCase("wrong sha256", new ReleaseFile(server.url("/program"), "0".repeat(64), null), Resources.formatDownloadMismatch("Claude Code")),
        new RefusedFileCase("smaller", new ReleaseFile(server.url("/program"), sha256, body.length - 1), Resources.formatDownloadMismatch("Claude Code")),
        new RefusedFileCase("larger", new ReleaseFile(server.url("/program"), sha256, body.length + 1), Resources.formatDownloadMismatch("Claude Code")),
        new RefusedFileCase("missing", new ReleaseFile(server.url("/missing"), sha256, null), Resources.formatDownloadFailed("Claude Code", 404)),
        new RefusedFileCase("empty", new ReleaseFile(server.url("/empty"), sha256, null), Resources.formatDownloadFailed("Claude Code", 204))
      ];
      for (const test of cases) {
        const failure = await Assert.throwsAsync(() => ReleaseDownload.save(test.file, directory.resolve(`program-${test.name}`), "Claude Code",
          () => undefined, new AbortController().signal), Error);
        Assert.areEqual(test.message, failure.message, test.name);
      }
      Assert.areEqual("The Claude Code download failed its size or checksum check. Nothing was installed.", Resources.formatDownloadMismatch("Claude Code"));
      Assert.areEqual("Downloading Claude Code failed with HTTP status 404. Nothing was installed.", Resources.formatDownloadFailed("Claude Code", 404));
    });
  }

  @TestMethod
  public checksTheSha512InPlaceOfTheSha256WhenTheFileListsOne(): Promise<void> {
    return ReleaseDownloadTests.withServer(async (server, directory) => {
      const sha512 = createHash("sha512").update(body).digest("hex");
      const cases: readonly CheckedFileCase[] = [
        new CheckedFileCase("sha512", new ReleaseFile(server.url("/program"), null, null, sha512), true),
        new CheckedFileCase("both", new ReleaseFile(server.url("/program"), "0".repeat(64), body.length, sha512), true),
        new CheckedFileCase("wrong", new ReleaseFile(server.url("/program"), sha256, null, "0".repeat(128)), false),
        new CheckedFileCase("sha256", new ReleaseFile(server.url("/program"), sha256, null, sha256), false)
      ];
      for (const test of cases) {
        const path = directory.resolve(test.name);
        const saving = ReleaseDownload.save(test.file, path, "Antigravity", () => undefined, new AbortController().signal);

        if (test.saved)
          await saving;
        else
          Assert.areEqual(Resources.formatDownloadMismatch("Antigravity"), (await Assert.throwsAsync(() => saving, Error)).message, test.name);
        Assert.areEqual(test.saved ? body.toString() : null, existsSync(path) ? readFileSync(path, "utf8") : null, test.name);
      }
      Assert.isNull(new ReleaseFile(server.url("/program"), sha256, null).sha512);
    });
  }

  @TestMethod
  public saysTheReleasesCantBeReachedWhenTheirServerIsntThereOrTheConnectionDropsMidDownload(): Promise<void> {
    return ReleaseDownloadTests.withServer(async (server, directory) => {
      server.cut("/cut", body);
      const cases: readonly UnreachableCase[] = [new UnreachableCase("closed", "http://localhost:1/program"), new UnreachableCase("cut", server.url("/cut"))];
      for (const test of cases) {
        const failure = await Assert.throwsAsync(() => ReleaseDownload.save(new ReleaseFile(test.url, sha256, null), directory.resolve(`program-${test.name}`),
          "Claude Code", () => undefined, new AbortController().signal), Error);
        Assert.areEqual(Resources.formatReleasesUnreachable("Claude Code"), failure.message, test.name);
        Assert.isInstanceOf(failure.cause, TypeError);
      }
      Assert.areEqual("TeamRun couldn't reach Claude Code's releases, or lost the connection while it downloaded one. Check the network connection and try again. "
        + "Nothing was installed.", Resources.formatReleasesUnreachable("Claude Code"));
    });
  }

  @TestMethod
  public stopsADownloadOfNoPublishedSizeOncePastItsLimitOf1GiBUnlessGivenAnother(): Promise<void> {
    return ReleaseDownloadTests.withServer(async (server, directory) => {
      const failure = await Assert.throwsAsync(() => ReleaseDownload.save(new ReleaseFile(server.url("/program"), sha256, null), directory.resolve("over"), "Claude Code",
        () => undefined, new AbortController().signal, body.length - 1), Error);

      await ReleaseDownload.save(new ReleaseFile(server.url("/program"), sha256, null), directory.resolve("at"), "Claude Code", () => undefined,
        new AbortController().signal, body.length);

      Assert.areEqual(Resources.formatDownloadTooLarge("Claude Code", body.length - 1), failure.message);
      Assert.areEqual(body.toString(), readFileSync(directory.resolve("at"), "utf8"));
      Assert.areEqual(1024 * 1024 * 1024, Resources.releaseDownloadLimit);
      Assert.areEqual("The Claude Code download was larger than 18 bytes, more than any release TeamRun installs, so it was stopped. Nothing was installed.",
        Resources.formatDownloadTooLarge("Claude Code", 18));
    });
  }

  @TestMethod
  public savesAFileThatListsNoHashFromASafeAddress(): Promise<void> {
    return ReleaseDownloadTests.withServer(async (server, directory) => {
      await ReleaseDownload.save(new ReleaseFile(server.url("/program"), null, null), directory.resolve("program"), "Agent", () => undefined, new AbortController().signal);

      Assert.areEqual(body.toString(), readFileSync(directory.resolve("program"), "utf8"));
    });
  }

  @TestMethod
  public stopsAFileThatListsNoHashWhenItsAnswerLeftHttpsButKeepsOneItCanCheck(): Promise<void> {
    return ReleaseDownloadTests.withServer(async (_, directory) => {
      const fetching = globalThis.fetch;
      globalThis.fetch = (): Promise<Response> => Promise.resolve(Object.defineProperty(new Response(body), "url", { value: "http://example.com/program" }));
      try {
        const failure = await Assert.throwsAsync(() => ReleaseDownload.save(new ReleaseFile("https://example.com/program", null, null), directory.resolve("insecure"), "Agent",
          () => undefined, new AbortController().signal), Error);
        await ReleaseDownload.save(new ReleaseFile("https://example.com/program", sha256, null), directory.resolve("checked"), "Agent", () => undefined, new AbortController().signal);

        Assert.areEqual(Resources.formatDownloadInsecure("Agent"), failure.message);
        Assert.isFalse(existsSync(directory.resolve("insecure")));
        Assert.areEqual(body.toString(), readFileSync(directory.resolve("checked"), "utf8"));
      }
      finally {
        globalThis.fetch = fetching;
      }
    });
  }

  @TestMethod
  public leavesNoFileOnceADownloadFailsEvenWhileTheThreadPoolIsBusy(): Promise<void> {
    return ReleaseDownloadTests.withServer(async (server, directory) => {
      server.cut("/cut", body);
      const cases: readonly LeftFileCase[] = [
        new LeftFileCase("cut", new ReleaseFile(server.url("/cut"), sha256, null), false),
        new LeftFileCase("cut while busy", new ReleaseFile(server.url("/cut"), sha256, null), true),
        new LeftFileCase("closed", new ReleaseFile("http://localhost:1/program", sha256, null), false),
        new LeftFileCase("missing", new ReleaseFile(server.url("/missing"), sha256, null), false),
        new LeftFileCase("mismatch", new ReleaseFile(server.url("/program"), "0".repeat(64), null), false),
        new LeftFileCase("larger than published", new ReleaseFile(server.url("/program"), sha256, body.length - 1), true)
      ];
      for (const test of cases) {
        const path = directory.resolve(test.name);
        const pool = test.busy ? Array.from({ length: 4 }, () => promisify(pbkdf2)("password", "salt", 20000, 32, "sha256")) : [];

        await Assert.throwsAsync(() => ReleaseDownload.save(test.file, path, "Claude Code", () => undefined, new AbortController().signal), Error);
        const there = existsSync(path);
        await Promise.all(pool);

        Assert.isFalse(there, test.name);
        Assert.isFalse(existsSync(path), test.name);
      }
    });
  }

  @TestMethod
  public throwsAReleaseSourceExceptionWithTheDownloadsFailureAndTheCleanUpsWhenItsFileCantBeRemoved(): Promise<void> {
    return ReleaseDownloadTests.withServer(async (server, directory) => {
      const path = directory.resolve("program");
      const moved = directory.resolve("moved");

      const failure = await Assert.throwsAsync(() => ReleaseDownload.save(new ReleaseFile(server.url("/program"), "0".repeat(64), null), path, "Claude Code", () => {
        if (existsSync(moved))
          return;
        renameSync(path, moved);
        mkdirSync(path);
      }, new AbortController().signal), ReleaseSourceException);
      const cleanup = failure.cause;

      Assert.areEqual(Resources.formatDownloadMismatch("Claude Code"), failure.message);
      Assert.isInstanceOf(cleanup, SuppressedError);
      Assert.areEqual(Resources.formatDownloadMismatch("Claude Code"), cleanup instanceof SuppressedError ? (cleanup.suppressed as Error).message : null);
      Assert.areEqual("ERR_FS_EISDIR", cleanup instanceof SuppressedError ? (cleanup.error as NodeJS.ErrnoException).code : null);
      Assert.isTrue(statSync(path).isDirectory());
      Assert.areEqual(body.toString(), readFileSync(moved, "utf8"));
    });
  }

  @TestMethod
  public async closesAStreamAndRejectsWithItsErrorWhenItsCloseFailsButNotWithTheErrorItWasDestroyedWith(): Promise<void> {
    const output = new Writable({ write: (_chunk, _encoding, callback) => callback(), destroy: (_error, callback) => callback(new Error("close failed")) });
    const cut = new Writable({ write: (_chunk, _encoding, callback) => callback(), destroy: (error, callback) => setImmediate(() => callback(error)) });
    const seen: string[] = [];
    cut.on("error", error => seen.push(error.message));

    const failure = await Assert.throwsAsync(() => ReleaseDownload.close(output), Error);
    await ReleaseDownload.close(output);
    cut.destroy(new Error("cut"));
    await ReleaseDownload.close(cut);

    Assert.areEqual("close failed", failure.message);
    Assert.isTrue(output.closed);
    Assert.areEqual("cut", seen.join(","));
    Assert.isTrue(cut.closed);
  }

  @TestMethod
  public neverWritesOverAFileThatIsAlreadyThere(): Promise<void> {
    return ReleaseDownloadTests.withServer(async (server, directory) => {
      const path = directory.resolve("program");
      writeFileSync(path, "kept");

      await Assert.throwsAsync(() => ReleaseDownload.save(new ReleaseFile(server.url("/program"), sha256, null), path, "Claude Code", () => undefined,
        new AbortController().signal), Error);

      Assert.isTrue(existsSync(path));
      Assert.areEqual("kept", readFileSync(path, "utf8"));
    });
  }

  private static async withServer(test: (server: LocalHttpServer, directory: TemporaryDirectory) => Promise<void>): Promise<void> {
    using directory = new TemporaryDirectory();
    await using server = (await LocalHttpServer.start()).serve("/program", body).serve("/empty", Buffer.alloc(0), 204);
    await test(server, directory);
  }
}

class SavedSizeCase {
  public readonly name: string;
  public readonly file: string;
  public readonly bytes: number | null;

  public constructor(name: string, file: string, bytes: number | null) {
    this.name = name;
    this.file = file;
    this.bytes = bytes;
  }
}

class RefusedFileCase {
  public readonly name: string;
  public readonly file: ReleaseFile;
  public readonly message: string;

  public constructor(name: string, file: ReleaseFile, message: string) {
    this.name = name;
    this.file = file;
    this.message = message;
  }
}

class CheckedFileCase {
  public readonly name: string;
  public readonly file: ReleaseFile;
  public readonly saved: boolean;

  public constructor(name: string, file: ReleaseFile, saved: boolean) {
    this.name = name;
    this.file = file;
    this.saved = saved;
  }
}

class UnreachableCase {
  public readonly name: string;
  public readonly url: string;

  public constructor(name: string, url: string) {
    this.name = name;
    this.url = url;
  }
}

class LeftFileCase {
  public readonly name: string;
  public readonly file: ReleaseFile;
  public readonly busy: boolean;

  public constructor(name: string, file: ReleaseFile, busy: boolean) {
    this.name = name;
    this.file = file;
    this.busy = busy;
  }
}
