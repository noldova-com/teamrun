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
    const cases: readonly [string, string, boolean, string | null][] = [
      ["darwin", "x64", false, "darwin_amd64"], ["darwin", "arm64", true, "darwin_arm64"], ["linux", "x64", false, "linux_amd64"],
      ["linux", "arm64", false, "linux_arm64"], ["linux", "x64", true, "linux_amd64_musl"], ["linux", "arm64", true, "linux_arm64_musl"],
      ["win32", "x64", false, "windows_amd64"], ["win32", "arm64", true, "windows_arm64"], ["linux", "mips", false, null], ["aix", "x64", false, null],
      ["freebsd", "x64", true, null]
    ];

    for (const [platform, architecture, isMusl, key] of cases) {
      Assert.areEqual(key, AntigravityReleaseChannel.keyOf(platform, architecture, isMusl), `${platform} ${architecture} ${isMusl}`);
      const reader = AntigravityReleaseChannel.readerFor(Resources.antigravityFeedAddress, platform, architecture, isMusl, 1);
      Assert.areEqual(!Object.isNull(key), !Object.isNull(reader), `${platform} ${architecture} ${isMusl}`);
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
    const cases: readonly [string, string, string | null][] = [
      ["/missing.json", "linux", Resources.formatAntigravityFeedStatus(404)],
      ["/not-json.json", "linux", null],
      ["/no-version.json", "linux", null],
      ["/no-url.json", "linux", null],
      ["/old.json", "linux", Resources.formatAntigravityFeedUnusable("1.5.27")],
      ["/no-sha.json", "linux", Resources.formatAntigravityFeedNoChecksum("1.5.28")],
      ["/upper-sha.json", "linux", Resources.formatAntigravityFeedNoChecksum("1.5.28")],
      ["/short-sha.json", "linux", Resources.formatAntigravityFeedNoChecksum("1.5.28")],
      ["/elsewhere.json", "linux", Resources.formatAntigravityAddressRefused("1.5.28", "https://example.com/antigravity-public/antigravity-cli/a.tar.gz")],
      ["/exe.json", "linux", Resources.formatAntigravityAddressRefused("1.5.28", PROGRAM)],
      ["/old.json", "win32", Resources.formatAntigravityFeedUnusable("1.5.27")],
      ["/no-sha.json", "win32", Resources.formatAntigravityFeedNoChecksum("1.5.28")]
    ];

    for (const [path, platform, reason] of cases) {
      const failure = await Assert.throwsAsync(() => new AntigravityReleaseChannel(server.url(path), platform, 10_000).readAsync(), ReleaseSourceException);

      if (Object.isNull(reason))
        Assert.isTrue(failure.message.startsWith("TeamRun couldn't read the latest Antigravity CLI from Google's update feed: "), `${path} ${failure.message}`);
      else
        Assert.areEqual(reason, failure.message, `${path} ${platform}`);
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
    const cases: readonly [string, string, boolean][] = [
      [ARCHIVE, "darwin", true],
      [`${folder}/linux-arm64/cli_linux_arm64.tar.gz`, "linux", true],
      [PROGRAM, "win32", true],
      [PROGRAM, "linux", false],
      [ARCHIVE, "win32", false],
      ["http://storage.googleapis.com/antigravity-public/antigravity-cli/a.tar.gz", "linux", false],
      ["https://storage.googleapis.com.example.com/antigravity-public/antigravity-cli/a.tar.gz", "linux", false],
      ["https://storage.googleapis.com:8443/antigravity-public/antigravity-cli/a.tar.gz", "linux", false],
      ["https://storage.googleapis.com/antigravity-public/other/a.tar.gz", "linux", false],
      ["https://storage.googleapis.com/antigravity-public/antigravity-cli/../other/a.tar.gz", "linux", false],
      [`${folder}/a.tar.gz?x=1`, "linux", false],
      [`${folder}/a.tar.gz#x`, "linux", false],
      ["https://user@storage.googleapis.com/antigravity-public/antigravity-cli/a.tar.gz", "linux", false],
      ["https://:secret@storage.googleapis.com/antigravity-public/antigravity-cli/a.tar.gz", "linux", false],
      [`${folder}/a.zip`, "linux", false],
      ["not an address", "linux", false]
    ];

    for (const [url, platform, taken] of cases)
      Assert.areEqual(taken, AntigravityRelease.isGoogleAddress(url, platform), `${url} ${platform}`);
  }

  private static manifest(version: string, url: string, sha512: string): Buffer {
    return Buffer.from(JSON.stringify({ version, url, sha512 }));
  }
}
