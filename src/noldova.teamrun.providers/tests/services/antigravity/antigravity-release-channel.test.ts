/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AntigravityRelease, AntigravityReleaseChannel, ReleaseSourceException, Resources } from "@noldova/teamrun.providers";

import { LocalHttpServer } from "../../fixtures/local-http-server.fixture.js";

const SHA512 = "a".repeat(128);
const ARCHIVE = "https://storage.googleapis.com/antigravity-public/antigravity-cli/1.5.28-5974023193100288/darwin-x64/cli_mac_x64.tar.gz";
const PROGRAM = "https://storage.googleapis.com/antigravity-public/antigravity-cli/1.5.28-5974023193100288/windows-x64/cli_windows_x64.exe";

@TestClass
export class AntigravityReleaseChannelTests {
  @TestMethod
  public async readsTheLatestCliForThisComputerFromItsManifestInGooglesUpdateFeed(): Promise<void> {
    await using server = (await LocalHttpServer.start())
      .serve("/manifests/darwin_amd64.json", AntigravityReleaseChannelTests.manifest("1.5.28", ARCHIVE, SHA512))
      .serve("/manifests/windows_amd64.json", AntigravityReleaseChannelTests.manifest("1.5.30", PROGRAM, SHA512));
    const mac = AntigravityReleaseChannel.readerFor(server.url("/manifests/"), "darwin", "x64", false, 10_000);
    const windows = AntigravityReleaseChannel.readerFor(server.url("/manifests/"), "win32", "x64", true, 10_000);

    const release = Object.isNull(mac) ? null : await mac();
    const program = Object.isNull(windows) ? null : await windows();

    Assert.areEqual(`1.5.28 ${ARCHIVE} ${SHA512} agy`, Object.isNull(release) ? null
      : `${release.version} ${release.url} ${release.sha512} ${release.programName}`);
    Assert.areEqual(`1.5.30 ${PROGRAM} agy.exe`, Object.isNull(program) ? null : `${program.version} ${program.url} ${program.programName}`);
    Assert.areEqual("/manifests/darwin_amd64.json,/manifests/windows_amd64.json", server.requests.map(t => t.split(" ", 1).join()).join(","));
  }

  @TestMethod
  public namesTheFeedsKeyForEachComputerItHasABuildForAndNoOther(): void {
    const cases: readonly FeedKeyCase[] = [
      new FeedKeyCase("macOS x64", "darwin", "x64", false, "darwin_amd64"),
      new FeedKeyCase("macOS arm64, musl ignored", "darwin", "arm64", true, "darwin_arm64"),
      new FeedKeyCase("Linux x64", "linux", "x64", false, "linux_amd64"),
      new FeedKeyCase("Linux arm64", "linux", "arm64", false, "linux_arm64"),
      new FeedKeyCase("Linux x64 musl", "linux", "x64", true, "linux_amd64_musl"),
      new FeedKeyCase("Linux arm64 musl", "linux", "arm64", true, "linux_arm64_musl"),
      new FeedKeyCase("Windows x64", "win32", "x64", false, "windows_amd64"),
      new FeedKeyCase("Windows arm64, musl ignored", "win32", "arm64", true, "windows_arm64"),
      new FeedKeyCase("Linux on another architecture", "linux", "mips", false, null),
      new FeedKeyCase("another platform", "aix", "x64", false, null),
      new FeedKeyCase("another platform with musl", "freebsd", "x64", true, null)
    ];

    for (const test of cases) {
      Assert.areEqual(test.key, AntigravityReleaseChannel.keyOf(test.platform, test.architecture, test.isMusl), test.name);
      const reader = AntigravityReleaseChannel.readerFor(Resources.antigravityFeedAddress, test.platform, test.architecture, test.isMusl, 1);
      Assert.areEqual(!Object.isNull(test.key), !Object.isNull(reader), test.name);
    }
    Assert.areEqual("https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/", Resources.antigravityFeedAddress);
  }

  @TestMethod
  public async refusesAFeedItCantReadOrWhoseManifestListsAnOlderVersionNoSha512OrAnAddressOutsideGooglesDownloads(): Promise<void> {
    await using server = (await LocalHttpServer.start())
      .serve("/not-json.json", Buffer.from("not json"))
      .serve("/no-version.json", Buffer.from(JSON.stringify({ url: ARCHIVE, sha512: SHA512 })))
      .serve("/no-url.json", Buffer.from(JSON.stringify({ version: "1.5.28", sha512: SHA512 })))
      .serve("/old.json", AntigravityReleaseChannelTests.manifest("1.5.27", ARCHIVE, SHA512))
      .serve("/no-sha.json", Buffer.from(JSON.stringify({ version: "1.5.28", url: ARCHIVE })))
      .serve("/upper-sha.json", AntigravityReleaseChannelTests.manifest("1.5.28", ARCHIVE, SHA512.toUpperCase()))
      .serve("/short-sha.json", AntigravityReleaseChannelTests.manifest("1.5.28", ARCHIVE, "a".repeat(64)))
      .serve("/elsewhere.json", AntigravityReleaseChannelTests.manifest("1.5.28", "https://example.com/antigravity-public/antigravity-cli/a.tar.gz", SHA512))
      .serve("/exe.json", AntigravityReleaseChannelTests.manifest("1.5.28", PROGRAM, SHA512));
    const cases: readonly RefusedFeedCase[] = [
      new RefusedFeedCase("missing", "/missing.json", "linux", Resources.formatAntigravityFeedStatus(404)),
      new RefusedFeedCase("not JSON", "/not-json.json", "linux", null),
      new RefusedFeedCase("no version", "/no-version.json", "linux", null),
      new RefusedFeedCase("no address", "/no-url.json", "linux", null),
      new RefusedFeedCase("older", "/old.json", "linux", Resources.formatAntigravityFeedUnusable("1.5.27")),
      new RefusedFeedCase("no sha512", "/no-sha.json", "linux", Resources.formatAntigravityFeedNoChecksum("1.5.28")),
      new RefusedFeedCase("upper-case sha512", "/upper-sha.json", "linux", Resources.formatAntigravityFeedNoChecksum("1.5.28")),
      new RefusedFeedCase("short sha512", "/short-sha.json", "linux", Resources.formatAntigravityFeedNoChecksum("1.5.28")),
      new RefusedFeedCase("address elsewhere", "/elsewhere.json", "linux",
        Resources.formatAntigravityAddressRefused("1.5.28", "https://example.com/antigravity-public/antigravity-cli/a.tar.gz")),
      new RefusedFeedCase("Windows build on Linux", "/exe.json", "linux", Resources.formatAntigravityAddressRefused("1.5.28", PROGRAM)),
      new RefusedFeedCase("older on Windows", "/old.json", "win32", Resources.formatAntigravityFeedUnusable("1.5.27")),
      new RefusedFeedCase("no sha512 on Windows", "/no-sha.json", "win32", Resources.formatAntigravityFeedNoChecksum("1.5.28"))
    ];

    for (const test of cases) {
      const failure = await Assert.throwsAsync(() => new AntigravityReleaseChannel(server.url(test.path), test.platform, 10_000).readAsync(),
        ReleaseSourceException);

      if (Object.isNull(test.reason))
        Assert.isTrue(failure.message.startsWith("TeamRun couldn't read the latest Antigravity CLI from Google's update feed: "),
          `${test.name} ${failure.message}`);
      else
        Assert.areEqual(test.reason, failure.message, test.name);
    }
  }

  @TestMethod
  public async saysWhyWhenTheFeedCantBeReached(): Promise<void> {
    const failure = await Assert.throwsAsync(() => new AntigravityReleaseChannel("http://localhost:1/manifests/linux_amd64.json", "linux", 10_000).readAsync(),
      ReleaseSourceException);

    Assert.isTrue(failure.message.startsWith("TeamRun couldn't read the latest Antigravity CLI from Google's update feed: "), failure.message);
    Assert.isTrue(failure.message.endsWith(". Nothing was installed."), failure.message);
    Assert.isInstanceOf(failure.cause, TypeError);
    Assert.areEqual("Google's update feed for the Antigravity CLI answered with HTTP status 503. Nothing was installed.",
      Resources.formatAntigravityFeedStatus(503));
    Assert.areEqual("Google's update feed lists no SHA-512 for the Antigravity CLI 1.5.28. Nothing was installed.",
      Resources.formatAntigravityFeedNoChecksum("1.5.28"));
    Assert.areEqual("Google's update feed points the Antigravity CLI 1.5.28 at https://example.com/a.tar.gz, which isn't a download in Google's "
      + "https://storage.googleapis.com/antigravity-public/antigravity-cli/. Nothing was installed.", Resources.formatAntigravityAddressRefused("1.5.28",
      "https://example.com/a.tar.gz"));
  }

  @TestMethod
  public takesOnlyAnHttpsDownloadInGooglesCliFolderEndingAsThePlatformsBuildDoes(): void {
    const folder = "https://storage.googleapis.com/antigravity-public/antigravity-cli/1.5.28-5974023193100288";
    const download = "storage.googleapis.com/antigravity-public/antigravity-cli/a.tar.gz";
    const cases: readonly GoogleAddressCase[] = [
      new GoogleAddressCase("macOS archive", ARCHIVE, "darwin", true),
      new GoogleAddressCase("Linux archive", `${folder}/linux-arm64/cli_linux_arm64.tar.gz`, "linux", true),
      new GoogleAddressCase("Windows program", PROGRAM, "win32", true),
      new GoogleAddressCase("Windows program on Linux", PROGRAM, "linux", false),
      new GoogleAddressCase("archive on Windows", ARCHIVE, "win32", false),
      new GoogleAddressCase("plain HTTP", "http://storage.googleapis.com/antigravity-public/antigravity-cli/a.tar.gz", "linux", false),
      new GoogleAddressCase("another host", "https://storage.googleapis.com.example.com/antigravity-public/antigravity-cli/a.tar.gz", "linux", false),
      new GoogleAddressCase("another port", "https://storage.googleapis.com:8443/antigravity-public/antigravity-cli/a.tar.gz", "linux", false),
      new GoogleAddressCase("another folder", "https://storage.googleapis.com/antigravity-public/other/a.tar.gz", "linux", false),
      new GoogleAddressCase("a folder up", "https://storage.googleapis.com/antigravity-public/antigravity-cli/../other/a.tar.gz", "linux", false),
      new GoogleAddressCase("a query", `${folder}/a.tar.gz?x=1`, "linux", false),
      new GoogleAddressCase("a fragment", `${folder}/a.tar.gz#x`, "linux", false),
      new GoogleAddressCase("a user", `https://user@${download}`, "linux", false),
      new GoogleAddressCase("a password", `https://:secret@${download}`, "linux", false),
      new GoogleAddressCase("another ending", `${folder}/a.zip`, "linux", false),
      new GoogleAddressCase("not an address", "not an address", "linux", false)
    ];

    for (const test of cases)
      Assert.areEqual(test.taken, AntigravityRelease.isGoogleAddress(test.url, test.platform), test.name);
  }

  private static manifest(version: string, url: string, sha512: string): Buffer {
    return Buffer.from(JSON.stringify({ version, url, sha512 }));
  }
}

class FeedKeyCase {
  public readonly name: string;
  public readonly platform: string;
  public readonly architecture: string;
  public readonly isMusl: boolean;
  public readonly key: string | null;

  public constructor(name: string, platform: string, architecture: string, isMusl: boolean, key: string | null) {
    this.name = name;
    this.platform = platform;
    this.architecture = architecture;
    this.isMusl = isMusl;
    this.key = key;
  }
}

class RefusedFeedCase {
  public readonly name: string;
  public readonly path: string;
  public readonly platform: string;
  public readonly reason: string | null;

  public constructor(name: string, path: string, platform: string, reason: string | null) {
    this.name = name;
    this.path = path;
    this.platform = platform;
    this.reason = reason;
  }
}

class GoogleAddressCase {
  public readonly name: string;
  public readonly url: string;
  public readonly platform: string;
  public readonly taken: boolean;

  public constructor(name: string, url: string, platform: string, taken: boolean) {
    this.name = name;
    this.url = url;
    this.platform = platform;
    this.taken = taken;
  }
}
