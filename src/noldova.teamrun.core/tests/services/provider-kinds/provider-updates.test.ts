/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ProviderKindsService, ProviderKindVersions, ProviderUpdateChoice, ProviderUpdateRecord, ProviderUpdates, Resources } from "@noldova/teamrun.core";
import { type ProviderKindInstallation, ProviderKindInstallState, ProviderKindParams } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import { FakeProviderKindInstallation } from "../../fixtures/fake-provider-kind-installation.fixture.js";
import { FakeToolUpdateChecks } from "../../fixtures/fake-tool-update-checks.fixture.js";
import { RecordingProviderUpdateNotices } from "../../fixtures/recording-provider-update-notices.fixture.js";

const day = Resources.providerUpdateWait;
const params = new ProviderKindParams("agy");

@TestClass
export class ProviderUpdatesTests {
  @TestMethod
  public async updatesAProviderOnceItsNewVersionHasBeenTheNewestForADayAndSaysSo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    const notices = new RecordingProviderUpdateNotices();
    using updates = await ProviderUpdatesTests.startAsync(host, kinds, notices);

    await ProviderUpdatesTests.checkAsync(kinds, updates);
    host.timer.advance(day - 1);
    await ProviderUpdatesTests.checkAsync(kinds, updates);
    const early = installation.installs;
    host.timer.advance(1);
    await host.until("the update to start", () => installation.installs === 1);
    ProviderUpdatesTests.complete(installation, "2.0.0");
    await host.until("the notice", () => notices.lines.length === 2);
    await updates.whenIdleAsync();

    const [record] = await host.context.providerUpdates.listAsync();
    Assert.areEqual(0, early);
    Assert.areEqual("withdraw agy|updated agy Fake provider 2.0.0", notices.take().split("|").sort((a, b) => b.localeCompare(a)).join("|"));
    Assert.areEqual(`null 2.0.0 ${day}`, `${String(record?.version)} ${String(record?.updatedVersion)} ${String(record?.updatedAt)}`);
    const shown = ProviderUpdatesTests.shown(await kinds.listInstallations());
    Assert.areEqual(`Installed 2.0.0 ${new Date(day).toISOString()}`, `${String(shown?.state)} ${String(shown?.updatedVersion)} ${String(shown?.updatedAt)}`);
  }

  @TestMethod
  public async checksByItselfWhenAVersionsDayEndsAndAtTheLatestEverySixHoursAndStopsOnceDisposed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    installation.versions = new ProviderKindVersions("1.0.0", "1.0.0");
    const updates = await ProviderUpdatesTests.startAsync(host, kinds, new RecordingProviderUpdateNotices());

    host.timer.advance(Resources.providerUpdateCheckInterval - 1);
    const early = installation.reads;
    host.timer.advance(1);
    await host.until("the first check", () => installation.reads === 1);
    updates[Symbol.dispose]();
    await kinds.checkInstallationsAsync();
    await updates.whenIdleAsync();
    host.timer.advance(day);
    await Promise.resolve();

    Assert.areEqual(0, early);
    Assert.areEqual(2, installation.reads);
    Assert.areEqual(0, (await host.context.providerUpdates.listAsync()).length);
  }

  @TestMethod
  public async startsTheDayAgainForANewerVersionAndDropsAWithdrawnOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    using updates = await ProviderUpdatesTests.startAsync(host, kinds, new RecordingProviderUpdateNotices());
    const saved = async (): Promise<string> => {
      const [record] = await host.context.providerUpdates.listAsync();
      return `${String(record?.version)} ${String(record?.seenAt)}`;
    };

    await ProviderUpdatesTests.checkAsync(kinds, updates);
    const first = await saved();
    host.timer.advance(10);
    installation.versions = new ProviderKindVersions("1.0.0", "3.0.0");
    await ProviderUpdatesTests.checkAsync(kinds, updates);
    const newer = await saved();
    installation.versions = new ProviderKindVersions("1.0.0", "3.0.0", null, true);
    await ProviderUpdatesTests.checkAsync(kinds, updates);

    Assert.areEqual("2.0.0 0", first);
    Assert.areEqual("3.0.0 10", newer);
    Assert.areEqual("null 0", await saved());
    Assert.areEqual(0, installation.installs);
  }

  @TestMethod
  public async offersAVersionOnceWhenThePersonWantsToBeAskedAndTakesTheOfferBackWhenItIsNoLongerTheNewest(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    await host.context.providerUpdates.saveAsync(new ProviderUpdateRecord("agy", "2.0.0", 0));
    const notices = new RecordingProviderUpdateNotices();
    using updates = await ProviderUpdatesTests.startAsync(host, kinds, notices, ProviderUpdateChoice.Ask);
    host.timer.advance(day);
    await host.until("the offer", () => notices.lines.length === 1);

    await ProviderUpdatesTests.checkAsync(kinds, updates);
    const offered = notices.take();
    installation.versions = new ProviderKindVersions("1.0.0", "3.0.0");
    await ProviderUpdatesTests.checkAsync(kinds, updates);

    Assert.areEqual("offer agy Fake provider 2.0.0", offered);
    Assert.areEqual("withdraw agy", notices.take());
    Assert.areEqual(0, installation.installs);
  }

  @TestMethod
  public async saysAnUpdateFailedOnceForAVersionKeepsTheReasonAndTriesAgainAtTheNextCheck(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    const notices = new RecordingProviderUpdateNotices();
    using updates = await ProviderUpdatesTests.dueAsync(host, kinds, notices);
    await host.until("the first try", () => installation.installs === 1);

    installation.fail(new Error("npm ended with 1."));
    await host.until("the notice", () => notices.lines.length === 1);
    await installation.read;
    await updates.whenIdleAsync();
    const tries = installation.installs;
    const reason = ProviderUpdatesTests.shown(await kinds.listInstallations())?.reason;
    await installation.read;
    await updates.whenIdleAsync();
    await host.until("the second try", () => installation.installs === 2);
    installation.fail("no space left");
    await host.until("the second failure", () => !kinds.isInstalling("agy"));
    await updates.whenIdleAsync();

    Assert.areEqual(1, tries);
    Assert.areEqual("npm ended with 1.", reason);
    Assert.areEqual("failed agy Fake provider 2.0.0: npm ended with 1.", notices.take());
  }

  @TestMethod
  public async leavesAnUpdateThePersonCancelledUntilTheNextVersion(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    const notices = new RecordingProviderUpdateNotices();
    using updates = await ProviderUpdatesTests.dueAsync(host, kinds, notices);
    await host.until("the update to start", () => installation.installs === 1);

    kinds.cancelInstall(params);
    await host.until("the update to end", () => !kinds.isInstalling("agy"));
    await updates.whenIdleAsync();
    await ProviderUpdatesTests.checkAsync(kinds, updates);

    Assert.areEqual(1, installation.installs);
    Assert.areEqual("2.0.0", (await host.context.providerUpdates.listAsync())[0]?.cancelledVersion);
    Assert.areEqual("withdraw agy", notices.take());
  }

  @TestMethod
  public async installsNothingWhenAnotherVersionIsTheNewestOnceTheProgramIsFree(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    installation.updatesWhenUnused = true;
    const use = host.registry.uses.use("agy");
    const notices = new RecordingProviderUpdateNotices();
    using updates = await ProviderUpdatesTests.dueAsync(host, kinds, notices);
    await host.until("the update to wait", () => kinds.isInstalling("agy"));
    const waiting = ProviderUpdatesTests.shown(await kinds.listInstallations());

    installation.versions = new ProviderKindVersions("1.0.0", "3.0.0");
    use[Symbol.dispose]();
    await host.until("the wait to end", () => !kinds.isInstalling("agy"));
    await installation.read;
    await updates.whenIdleAsync();

    Assert.areEqual(`${ProviderKindInstallState.Installing} true`, `${String(waiting?.state)} ${String(waiting?.waits)}`);
    Assert.areEqual(0, installation.installs);
    Assert.areEqual("3.0.0", (await host.context.providerUpdates.listAsync())[0]?.version);
    Assert.areEqual("", notices.take());
    Assert.isFalse(host.registry.uses.isHeld("agy"));
  }

  @TestMethod
  public async leavesAloneAProviderThatComesWithTeamRunOneThatIsntInstalledAndOneAlreadyInstalling(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    const [pinned] = ProviderUpdatesTests.provider(host, "pinned");
    pinned.comesWithTeamRun = true;
    const [missing] = ProviderUpdatesTests.provider(host, "missing");
    missing.isInstalled = false;
    missing.versions = new ProviderKindVersions(null, "2.0.0");
    const notices = new RecordingProviderUpdateNotices();
    const byHand = kinds.checkInstallationsAsync().then(() => kinds.install(params));
    await host.until("the install by hand", () => installation.installs === 1);

    const outcome = await kinds.updateAsync("agy", "2.0.0");
    using updates = await ProviderUpdatesTests.dueAsync(host, kinds, notices);
    ProviderUpdatesTests.complete(installation, "2.0.0");
    await byHand;
    await updates.whenIdleAsync();

    Assert.areEqual("Superseded", outcome);
    Assert.areEqual("1,0,0", [installation, pinned, missing].map(t => t.installs).join(","));
    Assert.areEqual("agy", (await host.context.providerUpdates.listAsync()).filter(t => !Object.isNull(t.updatedVersion)).map(t => t.kind).join(","));
  }

  @TestMethod
  public async writesARecordThatCouldntBeKept(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [, kinds] = ProviderUpdatesTests.provider(host);
    using updates = await ProviderUpdatesTests.startAsync(host, kinds, new RecordingProviderUpdateNotices());
    host.context.providerUpdates.saveAsync = () => Promise.reject(new TypeError("The database is closed."));

    await ProviderUpdatesTests.checkAsync(kinds, updates);

    Assert.areEqual("Looking after the providers' updates failed: TypeError.", host.log.lines.at(-1));
  }

  private static provider(host: CoreHost, kind: string = "agy"): readonly [FakeProviderKindInstallation, ProviderKindsService] {
    const installation = new FakeProviderKindInstallation();
    installation.isInstalled = true;
    installation.versions = new ProviderKindVersions("1.0.0", "2.0.0");
    const adapter = new FakeProviderAdapter(kind);
    adapter.installation = installation;
    host.registry.register(adapter);
    return [installation, new ProviderKindsService(host.registry, host.providers, host.events, new FakeToolUpdateChecks(true))];
  }

  private static async startAsync(host: CoreHost, kinds: ProviderKindsService, notices: RecordingProviderUpdateNotices,
    choice: ProviderUpdateChoice = ProviderUpdateChoice.Automatically): Promise<ProviderUpdates> {
    const updates = new ProviderUpdates(host.context.providerUpdates, kinds, () => choice, notices, host.timer, host.log);
    await updates.startAsync();
    return updates;
  }

  private static async dueAsync(host: CoreHost, kinds: ProviderKindsService, notices: RecordingProviderUpdateNotices): Promise<ProviderUpdates> {
    await host.context.providerUpdates.saveAsync(new ProviderUpdateRecord("agy", "2.0.0", 0));
    host.timer.advance(day);
    const updates = await ProviderUpdatesTests.startAsync(host, kinds, notices);
    await ProviderUpdatesTests.checkAsync(kinds, updates);
    return updates;
  }

  private static async checkAsync(kinds: ProviderKindsService, updates: ProviderUpdates): Promise<void> {
    await kinds.checkInstallationsAsync();
    await updates.whenIdleAsync();
  }

  private static complete(installation: FakeProviderKindInstallation, version: string): void {
    installation.versions = new ProviderKindVersions(version, version);
    installation.complete();
  }

  private static shown(installations: readonly ProviderKindInstallation[]): ProviderKindInstallation | undefined {
    return installations.find(t => t.kind === "agy");
  }
}
