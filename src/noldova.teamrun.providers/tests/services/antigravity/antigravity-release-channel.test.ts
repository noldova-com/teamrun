/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AcpRegistry, AcpRegistryListing, AntigravityReleaseChannel, ReleaseSourceException, Resources } from "@noldova/teamrun.providers";

const SHA256 = "a".repeat(64);
const ARCHIVE = "https://dl.google.com/agy-extensions/releases/linux/agy-acp-server-1.5.2-linux-x86_64.zip";

@TestClass
export class AntigravityReleaseChannelTests {
  @TestMethod
  public async readsTheLatestServerForThisComputerFromItsRegistryEntryKeepingItOutOfTheAddableAgents(): Promise<void> {
    const registry = AcpRegistry.read(AntigravityReleaseChannelTests.registry("1.5.2", { "linux-x86_64": { archive: ARCHIVE, cmd: "./agy_acp_server.par",
      sha256: SHA256.toUpperCase() } }));
    const linux = new AntigravityReleaseChannel(() => Promise.resolve(new AcpRegistryListing(registry, new Date())), "linux-x86_64", "linux");
    const windows = new AntigravityReleaseChannel(() => Promise.resolve(new AcpRegistryListing(registry, new Date())), "linux-x86_64", "win32");

    const release = await linux.readAsync();
    const named = await windows.readAsync();

    Assert.areEqual(`1.5.2 ${ARCHIVE} ${SHA256} agy_acp_server.par localharness_external`,
      `${release.version} ${release.url} ${release.sha256} ${release.executableName} ${release.harnessName}`);
    Assert.areEqual("agy_acp_server.exe localharness_external.exe", `${named.executableName} ${named.harnessName}`);
    Assert.areEqual("devin", registry.agents.map(t => t.id).join(","));
    Assert.areEqual("antigravity-acp", registry.providers.map(t => t.id).join(","));
    Assert.isTrue(registry.skipped.includes("antigravity-acp"));
    Assert.isNull(registry.findProvider("devin"));
  }

  @TestMethod
  public async refusesARegistryItCantReadOrWhoseEntryIsOlderHasNoChecksummedBuildOrPointsOutsideGooglesReleases(): Promise<void> {
    const entry = (version: string, archive: string, sha256: string | null): AcpRegistryListing => new AcpRegistryListing(AcpRegistry.read(
      AntigravityReleaseChannelTests.registry(version, { "linux-x86_64": { archive, cmd: "./agy_acp_server.par", ...(Object.isNull(sha256) ? {} : { sha256 }) } })),
    new Date());
    const empty = new AcpRegistryListing(AcpRegistry.read(JSON.stringify({ version: "1.0.0", agents: [] })), new Date());
    const cases: readonly [() => Promise<AcpRegistryListing>, string, string][] = [
      [() => Promise.reject(new Error("The ACP registry couldn't be reached.")), "linux-x86_64",
        Resources.formatAntigravityRegistryFailed("The ACP registry couldn't be reached.")],
      [() => Promise.resolve(new AcpRegistryListing(empty.registry, new Date(), "HTTP 503")), "linux-x86_64", Resources.formatAntigravityRegistryFailed("HTTP 503")],
      [() => Promise.resolve(empty), "linux-x86_64", Resources.formatAntigravityRegistryUnusable(null)],
      [() => Promise.resolve(entry("1.2.9", ARCHIVE, SHA256)), "linux-x86_64", Resources.formatAntigravityRegistryUnusable("1.2.9")],
      [() => Promise.resolve(entry("1.5.2", ARCHIVE, SHA256)), "windows-x86_64", Resources.formatAntigravityRegistryNoBuild("1.5.2")],
      [() => Promise.resolve(entry("1.5.2", ARCHIVE, null)), "linux-x86_64", Resources.formatAntigravityRegistryNoBuild("1.5.2")],
      [() => Promise.resolve(entry("1.5.2", "https://example.com/agy.zip", SHA256)), "linux-x86_64",
        Resources.formatAntigravityAddressRefused("1.5.2", "https://example.com/agy.zip")]
    ];

    for (const [read, target, reason] of cases) {
      const failure = await Assert.throwsAsync(() => new AntigravityReleaseChannel(read, target, "linux").readAsync(), ReleaseSourceException);

      Assert.areEqual(reason, failure.message);
    }
    Assert.areEqual("The ACP registry points Antigravity's server 1.5.2 at https://example.com/agy.zip, which isn't Google's "
      + "https://dl.google.com/agy-extensions/releases/. Nothing was installed.", Resources.formatAntigravityAddressRefused("1.5.2", "https://example.com/agy.zip"));
    Assert.areEqual("The ACP registry lists no Antigravity server. Nothing was installed.", Resources.formatAntigravityRegistryUnusable(null));
  }

  @TestMethod
  public async readsForAComputerTheRegistryHasATargetForAndForNoOther(): Promise<void> {
    const listing = new AcpRegistryListing(AcpRegistry.read(AntigravityReleaseChannelTests.registry("1.5.2", { "linux-x86_64": { archive: ARCHIVE,
      cmd: "./agy_acp_server.par", sha256: SHA256 } })), new Date());

    const read = AntigravityReleaseChannel.readerFor(() => Promise.resolve(listing), "linux", "x64");

    Assert.areEqual("1.5.2", Object.isNull(read) ? null : (await read()).version);
    Assert.isNull(AntigravityReleaseChannel.readerFor(() => Promise.resolve(listing), "linux", "mips"));
    Assert.isNull(AntigravityReleaseChannel.readerFor(() => Promise.resolve(listing), "aix", "x64"));
  }

  @TestMethod
  public leavesOutAnOwnProvidersEntryItCantReadAndKeepsItOutOfTheAddableAgents(): void {
    const registry = AcpRegistry.read(JSON.stringify({ version: "1.0.0", agents: [{ id: "antigravity-acp", name: "Google Antigravity" }] }));

    Assert.areEqual(0, registry.providers.length);
    Assert.areEqual(0, registry.agents.length);
    Assert.isNull(registry.findProvider("antigravity-acp"));
  }

  private static registry(version: string, binary: object): string {
    return JSON.stringify({ version: "1.0.0", agents: [
      { id: "antigravity-acp", name: "Google Antigravity", version, description: "Google's agent", distribution: { binary } },
      { id: "devin", name: "Devin", version: "1.0.0", description: "Devin", distribution: { npx: { package: "devin-acp@1.0.0" } } }
    ] });
  }
}
