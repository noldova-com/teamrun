/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { type IUnaskedUpdate, ProviderKindsService, ProviderKindVersions, ProviderUpdateChoice, ProviderUpdateRecord, ProviderUpdates, Resources } from "@noldova/teamrun.core";
import { ErrorCode, EventName, ProviderKindInstallation, ProviderKindInstallParams, ProviderKindInstallState } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import { FakeProviderKindInstallation } from "../../fixtures/fake-provider-kind-installation.fixture.js";
import { FakeProviderUpdateSettings } from "../../fixtures/fake-provider-update-settings.fixture.js";
import { FakeToolUpdateChecks } from "../../fixtures/fake-tool-update-checks.fixture.js";
import { RecordingProviderUpdateNotices } from "../../fixtures/recording-provider-update-notices.fixture.js";

const day = Resources.providerUpdateWait;
const params = new ProviderKindInstallParams("agy");
const unasked: IUnaskedUpdate = { isWanted: true, beginWork: () => new DisposableStack() };

@TestClass
export class ProviderUpdatesTests {
  @TestMethod
  public async updatesAProviderOnceItsNewVersionHasBeenTheNewestForADayAndSaysSo(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    const notices = new RecordingProviderUpdateNotices();
    using updates = await ProviderUpdatesTests.startAsync(host, kinds, notices);

    const first = host.timer.begun;
    await ProviderUpdatesTests.checkAsync(kinds, updates);
    await ProviderUpdatesTests.restsAgainAsync(host, first);
    const second = host.timer.begun;
    host.timer.advance(day - 1);
    await ProviderUpdatesTests.checkAsync(kinds, updates);
    await ProviderUpdatesTests.restsAgainAsync(host, second);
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
  public async tellsTheWindowsWhenANewVersionInstallsItselfOnceItIsSeen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    const told: ProviderKindInstallation[] = [];
    host.events.subscribe({
      onEvent: event => {
        if (event.name === EventName.ProviderKindInstallationChanged)
          told.push(ProviderKindInstallation.fromJson(event.payload));
      }
    });
    using updates = await ProviderUpdatesTests.startAsync(host, kinds, new RecordingProviderUpdateNotices());
    const last = (): string => `${String(told.at(-1)?.update)} ${String(told.at(-1)?.installsAt)}`;

    await ProviderUpdatesTests.checkAsync(kinds, updates);
    const seen = last();
    host.timer.advance(10);
    installation.versions = new ProviderKindVersions("1.0.0", "3.0.0");
    await ProviderUpdatesTests.checkAsync(kinds, updates);
    const newer = last();
    installation.versions = new ProviderKindVersions("1.0.0", "3.0.0", null, true);
    await ProviderUpdatesTests.checkAsync(kinds, updates);

    Assert.areEqual(`2.0.0 ${new Date(day).toISOString()}`, seen);
    Assert.areEqual(`3.0.0 ${new Date(day + 10).toISOString()}`, newer);
    Assert.areEqual("null null", last());
  }

  @TestMethod
  public async offersAVersionOnceWhenThePersonWantsToBeAskedAndTakesTheOfferBackWhenItIsNoLongerTheNewest(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    await host.context.providerUpdates.saveAsync(new ProviderUpdateRecord("agy", "2.0.0", 0));
    const notices = new RecordingProviderUpdateNotices();
    using updates = await ProviderUpdatesTests.startAsync(host, kinds, notices, new FakeProviderUpdateSettings(ProviderUpdateChoice.Ask));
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
    Assert.areEqual(new Date(day).toISOString(), ProviderUpdatesTests.shown(await kinds.listInstallations())?.installsAt);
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
    const shown = ProviderUpdatesTests.shown(await kinds.listInstallations());
    Assert.areEqual("2.0.0 null", `${String(shown?.update)} ${String(shown?.installsAt)}`);
    Assert.areEqual("withdraw agy", notices.take());
  }

  @TestMethod
  @TestData(true, "2.0.0 2.0.0 null")
  @TestData(false, "null null 2.0.0")
  public async notesACancelledAndADoneUpdateByHandOfAProgramWhoseVersionCouldNotBeRead(cancels: boolean, expected: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    installation.versions = new ProviderKindVersions(null, "2.0.0");
    using updates = await ProviderUpdatesTests.startAsync(host, kinds, new RecordingProviderUpdateNotices());
    await ProviderUpdatesTests.checkAsync(kinds, updates);

    const update = kinds.install(params);
    await host.until("the install by hand", () => installation.installs === 1);
    if (cancels) {
      installation.versions = new ProviderKindVersions("1.0.0", "2.0.0");
      kinds.cancelInstall(params);
    }
    else {
      ProviderUpdatesTests.complete(installation, "2.0.0");
    }
    await update;
    await ProviderUpdatesTests.checkAsync(kinds, updates);
    host.timer.advance(day);
    await ProviderUpdatesTests.checkAsync(kinds, updates);

    const [record] = await host.context.providerUpdates.listAsync();
    Assert.areEqual(expected, `${String(record?.version)} ${String(record?.cancelledVersion)} ${String(record?.updatedVersion)}`);
    Assert.areEqual(1, installation.installs);
  }

  @TestMethod
  public async notesACancelledOfferThatWasTakenBeforeTheVersionsWereReadAfterAStart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    await host.context.providerUpdates.saveAsync(new ProviderUpdateRecord("agy", "2.0.0", 0).offered());
    using updates = await ProviderUpdatesTests.startAsync(host, kinds, new RecordingProviderUpdateNotices(),
      new FakeProviderUpdateSettings(ProviderUpdateChoice.Ask));

    const taken = kinds.install(new ProviderKindInstallParams("agy", "2.0.0"));
    await host.until("the offered update", () => installation.installs === 1);
    kinds.cancelInstall(params);
    await taken;
    await ProviderUpdatesTests.checkAsync(kinds, updates);

    const [record] = await host.context.providerUpdates.listAsync();
    Assert.areEqual("2.0.0 2.0.0", `${String(record?.version)} ${String(record?.cancelledVersion)}`);
  }

  @TestMethod
  public async promisesNoUpdateInTheAnswerAndEveryEventOnceAnUpdateByHandIsCancelled(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    using updates = await ProviderUpdatesTests.startAsync(host, kinds, new RecordingProviderUpdateNotices());
    await ProviderUpdatesTests.checkAsync(kinds, updates);
    const promised = ProviderUpdatesTests.shown(await kinds.listInstallations())?.installsAt;
    const told: string[] = [];
    host.events.subscribe({
      onEvent: event => {
        if (event.name !== EventName.ProviderKindInstallationChanged)
          return;
        const { state, update, installsAt } = ProviderKindInstallation.fromJson(event.payload);
        if (state === ProviderKindInstallState.Installed)
          told.push(`${String(update)} ${String(installsAt)}`);
      }
    });
    const byHand = kinds.install(params);
    await host.until("the install by hand", () => installation.installs === 1);

    kinds.cancelInstall(params);
    const answer = await byHand;
    await updates.whenIdleAsync();

    Assert.areEqual(new Date(day).toISOString(), promised);
    Assert.areEqual("2.0.0 null", `${String(answer.update)} ${String(answer.installsAt)}`);
    Assert.areEqual("2.0.0 null", [...new Set(told)].join());
  }

  @TestMethod
  public async neitherPromisesNorStartsACancelledUpdateWhileItsCheckWaitsForAnotherProvidersSave(): Promise<void> {
    for (const isDue of [false, true]) {
      await using host = await CoreHost.createAsync();
      ProviderUpdatesTests.provider(host, "other");
      const [installation, kinds] = ProviderUpdatesTests.provider(host);
      const store = host.context.providerUpdates;
      if (isDue)
        await store.saveAsync(new ProviderUpdateRecord("agy", "2.0.0", 0));
      host.timer.advance(day);
      using updates = await ProviderUpdatesTests.startAsync(host, kinds, new RecordingProviderUpdateNotices());
      const save = store.saveAsync.bind(store);
      const released = Promise.withResolvers<void>();
      store.saveAsync = async record => {
        if (record.kind === "other")
          await released.promise;
        await save(record);
      };
      const told: string[] = [];
      host.events.subscribe({
        onEvent: event => {
          if (event.name !== EventName.ProviderKindInstallationChanged)
            return;
          const shown = ProviderKindInstallation.fromJson(event.payload);
          if (shown.kind === "agy" && shown.update === "2.0.0")
            told.push(String(shown.installsAt));
        }
      });
      await kinds.checkUnaskedAsync();
      const byHand = kinds.install(params);
      await host.until("the install by hand", () => installation.installs === 1);

      told.length = 0;
      kinds.cancelInstall(params);
      const answer = await byHand;
      released.resolve();
      await updates.whenIdleAsync();
      await ProviderUpdatesTests.checkAsync(kinds, updates);

      Assert.areEqual("2.0.0 null", `${String(answer.update)} ${String(answer.installsAt)}`);
      Assert.areEqual("null", [...new Set(told)].join());
      Assert.areEqual(1, installation.installs);
      Assert.isFalse(kinds.isInstalling("agy"));
      Assert.areEqual("2.0.0", (await store.listAsync()).find(t => t.kind === "agy")?.cancelledVersion);
    }
  }

  @TestMethod
  public async promisesTheNewWaitingDayThatACancelledVersionGetsAndUpdatesAfterIt(): Promise<void> {
    const same = new ProviderKindVersions("1.0.0", "2.0.0");
    const cases: readonly [string, ProviderKindVersions, number][] = [["pulled back", new ProviderKindVersions("1.0.0", "2.0.0", null, true), 0],
      ["installed version unread", new ProviderKindVersions(null, "2.0.0"), 0], ["clock set back", same, -1_000]];
    for (const [name, between, jump] of cases) {
      await using host = await CoreHost.createAsync();
      const [installation, kinds] = ProviderUpdatesTests.provider(host);
      using updates = await ProviderUpdatesTests.startAsync(host, kinds, new RecordingProviderUpdateNotices());
      await ProviderUpdatesTests.checkAsync(kinds, updates);
      const byHand = kinds.install(params);
      await host.until("the install by hand", () => installation.installs === 1);
      kinds.cancelInstall(params);
      await byHand;
      await updates.whenIdleAsync();
      const cancelled = ProviderUpdatesTests.shown(await kinds.listInstallations())?.installsAt;

      host.timer.jump(jump);
      for (const versions of [between, same]) {
        installation.versions = versions;
        await ProviderUpdatesTests.checkAsync(kinds, updates);
      }
      const [record] = await host.context.providerUpdates.listAsync();
      const shown = ProviderUpdatesTests.shown(await kinds.listInstallations())?.installsAt;
      host.timer.jump(day);
      await ProviderUpdatesTests.checkAsync(kinds, updates);
      await host.until("the update by itself", () => installation.installs === 2);
      ProviderUpdatesTests.complete(installation, "2.0.0");
      await host.until("the update to end", () => !kinds.isInstalling("agy"));
      await updates.whenIdleAsync();

      Assert.areEqual(null, cancelled, name);
      Assert.areEqual(new Date(jump + day).toISOString(), shown, name);
      Assert.areEqual(jump + day, record?.installsAt(), name);
    }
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

    const outcome = await kinds.updateAsync("agy", "2.0.0", unasked);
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

  @TestMethod
  public async onlySeesAVersionThePersonsOwnCheckFindsAndInstallsAndOffersNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    for (const choice of [ProviderUpdateChoice.Automatically, ProviderUpdateChoice.Ask]) {
      const kind = `own-${choice}`;
      const [installation] = ProviderUpdatesTests.provider(host, kind);
      const kinds = new ProviderKindsService(host.registry, host.providers, host.events, new FakeToolUpdateChecks(false));
      const notices = new RecordingProviderUpdateNotices();
      using updates = await ProviderUpdatesTests.startAsync(host, kinds, notices, new FakeProviderUpdateSettings(choice));

      await kinds.checkInstallationsAsync();
      await updates.whenIdleAsync();
      const seen = (await host.context.providerUpdates.listAsync()).find(t => t.kind === kind)?.version;
      host.timer.advance(day);
      await kinds.checkInstallationsAsync();
      await updates.whenIdleAsync();

      Assert.areEqual("2.0.0 0 ", `${String(seen)} ${installation.installs} ${notices.take()}`, choice);
      Assert.isFalse(kinds.isInstalling(kind), choice);
      host.registry.unregister(kind);
    }
  }

  @TestMethod
  public async actsOnACheckOfItsOwnThatJoinsTheReadThePersonAskedFor(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    await host.context.providerUpdates.saveAsync(new ProviderUpdateRecord("agy", "2.0.0", 0));
    host.timer.advance(day);
    const notices = new RecordingProviderUpdateNotices();
    using updates = await ProviderUpdatesTests.startAsync(host, kinds, notices, new FakeProviderUpdateSettings(ProviderUpdateChoice.Ask));
    installation.holdReads = true;
    const asked = kinds.checkInstallationsAsync();
    const own = kinds.checkUnaskedAsync();

    await installation.answerRead();
    await Promise.all([asked, own]);
    await updates.whenIdleAsync();

    Assert.areEqual(1, installation.reads);
    Assert.areEqual("offer agy Fake provider 2.0.0", notices.take());
  }

  @TestMethod
  public async dropsAWaitingUpdateOnceThePersonWantsToBeAskedAndOffersItInstead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    installation.updatesWhenUnused = true;
    using use = host.registry.uses.use("agy");
    const notices = new RecordingProviderUpdateNotices();
    const settings = new FakeProviderUpdateSettings();
    using updates = await ProviderUpdatesTests.dueAsync(host, kinds, notices, settings);
    await host.until("the update to wait", () => kinds.isInstalling("agy"));

    settings.tell();
    const isKept = kinds.isInstalling("agy");
    settings.choice = ProviderUpdateChoice.Ask;
    settings.tell();
    await host.until("the offer", () => notices.lines.length === 1);
    await updates.whenIdleAsync();

    const [record] = await host.context.providerUpdates.listAsync();
    Assert.isTrue(isKept);
    Assert.isTrue(host.registry.uses.isUsed("agy"), String(use));
    Assert.isFalse(kinds.isInstalling("agy"));
    Assert.areEqual(0, installation.installs);
    Assert.areEqual("offer agy Fake provider 2.0.0", notices.take());
    Assert.areEqual("2.0.0 null", `${String(record?.offeredVersion)} ${String(record?.cancelledVersion)}`);
  }

  @TestMethod
  public async readsWhetherTheUpdateIsStillWantedAgainAfterItsWait(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    installation.updatesWhenUnused = true;
    const use = host.registry.uses.use("agy");
    const notices = new RecordingProviderUpdateNotices();
    const settings = new FakeProviderUpdateSettings();
    using updates = await ProviderUpdatesTests.dueAsync(host, kinds, notices, settings);
    await host.until("the update to wait", () => kinds.isInstalling("agy"));

    settings.allowsUnasked = false;
    use[Symbol.dispose]();
    await host.until("the wait to end", () => !kinds.isInstalling("agy"));

    Assert.isFalse(updates.isWanted);
    Assert.areEqual(0, installation.installs);
    Assert.areEqual("", notices.take());
  }

  @TestMethod
  public async leavesAnInstallThePersonStartedAndOneThatCanNoLongerBeStoppedWhenItDropsItsOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    await kinds.checkInstallationsAsync();
    const byHand = kinds.install(params);
    await host.until("the install by hand", () => installation.installs === 1);
    kinds.dropUnasked();
    const isKept = installation.signal?.aborted;
    ProviderUpdatesTests.complete(installation, "1.0.0");
    await byHand;
    await installation.read;

    installation.versions = new ProviderKindVersions("1.0.0", "2.0.0");
    const own = kinds.updateAsync("agy", "2.0.0", unasked);
    await host.until("the update to start", () => installation.installs === 2);
    installation.commit();
    kinds.dropUnasked();
    ProviderUpdatesTests.complete(installation, "2.0.0");

    Assert.areEqual(false, isKept);
    Assert.areEqual("Updated", await own);
  }

  @TestMethod
  public async installsNothingByItselfWhenTheInstallerFindsAnotherVersionOrOnePulledBack(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    const notices = new RecordingProviderUpdateNotices();
    using updates = await ProviderUpdatesTests.dueAsync(host, kinds, notices);
    await host.until("the update to start", () => installation.installs === 1);
    const reads = installation.reads;

    installation.choose("3.0.0");
    await host.until("the update to end", () => !kinds.isInstalling("agy"));
    await updates.whenIdleAsync();
    const after = installation.checks.slice(reads).join(",");
    const second = kinds.updateAsync("agy", "2.0.0", unasked);
    await host.until("the second update to start", () => installation.installs === 2);
    installation.choose("2.0.0", true);

    Assert.areEqual("Superseded", await second);
    Assert.areEqual("false", after);
    Assert.areEqual("", notices.take());
    Assert.isNull(ProviderUpdatesTests.shown(await kinds.listInstallations())?.reason);
  }

  @TestMethod
  public async declaresWorkOnlyWhileAnUpdateOfItsOwnInstalls(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    installation.updatesWhenUnused = true;
    const use = host.registry.uses.use("agy");
    const work: string[] = [];
    const declareWork = (): Disposable => {
      work.push("began");
      return { [Symbol.dispose]: () => { work.push("ended"); } };
    };
    using updates = await ProviderUpdatesTests.dueAsync(host, kinds, new RecordingProviderUpdateNotices(), new FakeProviderUpdateSettings(), declareWork);
    await host.until("the update to wait", () => kinds.isInstalling("agy"));
    const waiting = work.join(",");

    use[Symbol.dispose]();
    await host.until("the update to start", () => installation.installs === 1);
    const during = work.join(",");
    ProviderUpdatesTests.complete(installation, "2.0.0");
    await host.until("the update to end", () => !kinds.isInstalling("agy"));
    await updates.whenIdleAsync();

    Assert.areEqual("|began|began,ended", [waiting, during, work.join(",")].join("|"));
  }

  @TestMethod
  public async installsTheVersionItOfferedOrSaysWhyItInstallsNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    const notices = new RecordingProviderUpdateNotices();
    using updates = await ProviderUpdatesTests.dueAsync(host, kinds, notices, new FakeProviderUpdateSettings(ProviderUpdateChoice.Ask));
    const refusedAsync = async (version: string): Promise<string> => {
      const failure = await Assert.throwsAsync(() => kinds.install(new ProviderKindInstallParams("agy", version)), ServiceException);
      Assert.areEqual(ErrorCode.Conflict, failure.info.name);
      return failure.message;
    };
    const gone = Resources.formatVersionNotOffered("Fake provider", "2.0.0");

    const other = await refusedAsync("1.5.0");
    installation.versions = new ProviderKindVersions("1.0.0", null);
    const unread = await refusedAsync("2.0.0");
    installation.versions = new ProviderKindVersions("1.0.0", "2.0.0");
    const late = refusedAsync("2.0.0");
    await host.until("the first install", () => installation.installs === 1);
    installation.choose("3.0.0");
    const replaced = await late;
    const taken = kinds.install(new ProviderKindInstallParams("agy", "2.0.0"));
    await host.until("the second install", () => installation.installs === 2);
    installation.choose("2.0.0");
    ProviderUpdatesTests.complete(installation, "2.0.0");
    await taken;
    await installation.read;
    await updates.whenIdleAsync();
    const again = await kinds.install(new ProviderKindInstallParams("agy", "2.0.0"));
    installation.versions = new ProviderKindVersions("2.0.0", "3.0.0");
    await ProviderUpdatesTests.checkAsync(kinds, updates);
    const outdated = await kinds.install(new ProviderKindInstallParams("agy", "2.0.0"));

    Assert.areEqual(Resources.formatVersionNotOffered("Fake provider", "1.5.0"), other);
    Assert.areEqual(Resources.formatVersionNotChecked("Fake provider", "2.0.0"), unread);
    Assert.areEqual(gone, replaced);
    Assert.areEqual("Installed 2.0.0 2", `${again.state} ${String(again.version)} ${installation.installs}`);
    Assert.areEqual("Installed 2.0.0 3.0.0", `${outdated.state} ${String(outdated.version)} ${String(outdated.update)}`);
    Assert.areEqual("2.0.0", (await host.context.providerUpdates.listAsync())[0]?.updatedVersion);
  }

  @TestMethod
  public async refusesAnOfferOnceANewerVersionCameOutOrItWasPulledBack(): Promise<void> {
    for (const versions of [new ProviderKindVersions("1.0.0", "3.0.0"), new ProviderKindVersions("1.0.0", "2.0.0", null, true), new ProviderKindVersions("2.5.0", "2.0.0")]) {
      await using host = await CoreHost.createAsync();
      const [installation, kinds] = ProviderUpdatesTests.provider(host);
      const notices = new RecordingProviderUpdateNotices();
      using updates = await ProviderUpdatesTests.dueAsync(host, kinds, notices, new FakeProviderUpdateSettings(ProviderUpdateChoice.Ask));
      const offered = notices.take();
      installation.versions = versions;

      const failure = await Assert.throwsAsync(() => kinds.install(new ProviderKindInstallParams("agy", "2.0.0")), ServiceException);
      await installation.read;
      await updates.whenIdleAsync();

      Assert.areEqual("offer agy Fake provider 2.0.0", offered);
      Assert.areEqual(Resources.formatVersionNotOffered("Fake provider", "2.0.0"), failure.message);
      Assert.areEqual(0, installation.installs);
      Assert.areEqual("withdraw agy", notices.take());
    }
  }

  @TestMethod
  public async looksForTheNewerVersionAgainAfterARefusedOfferEvenWhileItsOwnChecksAreOff(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const checks = new FakeToolUpdateChecks(true);
    const [installation, kinds] = ProviderUpdatesTests.provider(host, "agy", checks);
    using updates = await ProviderUpdatesTests.dueAsync(host, kinds, new RecordingProviderUpdateNotices(), new FakeProviderUpdateSettings(ProviderUpdateChoice.Ask));
    checks.allows = false;
    installation.versions = new ProviderKindVersions("1.0.0", "3.0.0");
    const before = installation.checks.length;

    await Assert.throwsAsync(() => kinds.install(new ProviderKindInstallParams("agy", "2.0.0")), ServiceException);
    await installation.read;
    await updates.whenIdleAsync();

    Assert.areEqual("true,true", installation.checks.slice(before).join(","));
    Assert.areEqual(0, installation.installs);
  }

  @TestMethod
  public async installsNothingByHandWhenTheInstallerFindsAnotherVersionThanTheOneShown(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    using updates = await ProviderUpdatesTests.startAsync(host, kinds, new RecordingProviderUpdateNotices());
    await ProviderUpdatesTests.checkAsync(kinds, updates);

    const byHand = kinds.install(params);
    await host.until("the install by hand", () => installation.installs === 1);
    installation.choose("2.0.1");
    const refusal = await Assert.throwsAsync(() => byHand, ServiceException);
    await updates.whenIdleAsync();
    const shown = ProviderUpdatesTests.shown(await kinds.listInstallations());

    Assert.areEqual(Resources.formatVersionNotOffered("Fake provider", "2.0.0"), refusal.message);
    Assert.areEqual("1.0.0 null null", `${String(shown?.version)} ${String(shown?.updatedVersion)} ${String(shown?.reason)}`);
  }

  @TestMethod
  public async answersEachRequestThatJoinsAnInstallForTheVersionItAskedFor(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    using updates = await ProviderUpdatesTests.startAsync(host, kinds, new RecordingProviderUpdateNotices());
    await ProviderUpdatesTests.checkAsync(kinds, updates);
    const shown = new ProviderKindInstallParams("agy", "2.0.0");
    const refusedAsync = async (version: string | null): Promise<string> => {
      const failure = await Assert.throwsAsync(() => kinds.install(new ProviderKindInstallParams("agy", version)), ServiceException);
      Assert.areEqual(ErrorCode.Conflict, failure.info.name);
      return failure.message;
    };

    const withdrawn = [refusedAsync("2.0.0"), refusedAsync("2.0.0"), refusedAsync(null)];
    await host.until("the install", () => installation.installs === 1);
    installation.choose("2.0.0", true);
    const refusals = await Promise.all(withdrawn);
    await updates.whenIdleAsync();
    const taken = [kinds.install(shown), kinds.install(shown)];
    await host.until("the second install", () => installation.installs === 2);
    const other = await refusedAsync("1.5.0");
    installation.choose("2.0.0");
    ProviderUpdatesTests.complete(installation, "2.0.0");
    const installed = await Promise.all(taken);
    await updates.whenIdleAsync();

    const gone = Resources.formatVersionNotOffered("Fake provider", "2.0.0");
    Assert.areEqual([gone, gone, gone].join("|"), refusals.join("|"));
    Assert.areEqual("TeamRun is already installing another version of Fake provider, so it didn't start 1.5.0.", other);
    Assert.areEqual("Installed,Installed", installed.map(t => t.state).join());
    Assert.areEqual(2, installation.installs);
  }

  @TestMethod
  public async installsNothingWhenTheVersionAWindowStillShowsIsNoLongerTheUpdateOnceItsClickArrives(): Promise<void> {
    for (const [isInstalled, latest] of [[true, "2.0.1"], [false, "2.0.1"], [false, "2.0.0"]] as const) {
      await using host = await CoreHost.createAsync();
      const [installation, kinds] = ProviderUpdatesTests.provider(host);
      using updates = await ProviderUpdatesTests.startAsync(host, kinds, new RecordingProviderUpdateNotices());
      await ProviderUpdatesTests.checkAsync(kinds, updates);
      const shown = ProviderUpdatesTests.shown(await kinds.listInstallations())?.update ?? null;
      installation.isInstalled = isInstalled;
      installation.versions = new ProviderKindVersions(isInstalled ? "1.0.0" : null, latest);
      await ProviderUpdatesTests.checkAsync(kinds, updates);

      const failure = await Assert.throwsAsync(() => kinds.install(new ProviderKindInstallParams("agy", shown)), ServiceException);
      await updates.whenIdleAsync();

      Assert.areEqual(Resources.formatVersionNotOffered("Fake provider", "2.0.0"), failure.message);
      Assert.areEqual(0, installation.installs);
    }
  }

  @TestMethod
  public async installsNothingWhenTheProgramIsRemovedWhileItsVersionsAreReadOnceMore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    using updates = await ProviderUpdatesTests.startAsync(host, kinds, new RecordingProviderUpdateNotices());
    await ProviderUpdatesTests.checkAsync(kinds, updates);

    installation.holdReads = true;
    const refusal = Assert.throwsAsync(() => kinds.install(params), ServiceException);
    installation.isInstalled = false;
    installation.versions = new ProviderKindVersions(null, "2.0.0");
    installation.holdReads = false;
    await installation.answerRead();
    const failure = await refusal;

    Assert.areEqual(Resources.formatVersionNotOffered("Fake provider", "2.0.0"), failure.message);
    Assert.areEqual(0, installation.installs);
  }

  @TestMethod
  public async cancelsAnUpdateByHandWhileItsVersionsAreReadOnceMore(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    using updates = await ProviderUpdatesTests.startAsync(host, kinds, new RecordingProviderUpdateNotices());
    await ProviderUpdatesTests.checkAsync(kinds, updates);

    installation.holdReads = true;
    const update = kinds.install(params);
    kinds.cancelInstall(params);
    installation.holdReads = false;
    await installation.answerRead();
    const { state, version } = await update;
    await updates.whenIdleAsync();

    Assert.areEqual("Installed 1.0.0 0", `${state} ${String(version)} ${installation.installs}`);
    Assert.areEqual("2.0.0", (await host.context.providerUpdates.listAsync())[0]?.cancelledVersion);
  }

  @TestMethod
  public async updatesAProgramThatIsThereButDoesNotReportItsVersion(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [installation, kinds] = ProviderUpdatesTests.provider(host);
    installation.versions = new ProviderKindVersions(null, "2.0.0");
    using updates = await ProviderUpdatesTests.startAsync(host, kinds, new RecordingProviderUpdateNotices());
    await ProviderUpdatesTests.checkAsync(kinds, updates);

    const update = kinds.install(new ProviderKindInstallParams("agy", "2.0.0"));
    await host.until("the install", () => installation.installs === 1);
    ProviderUpdatesTests.complete(installation, "2.0.0");

    Assert.areEqual("Installed", (await update).state);
  }

  private static provider(host: CoreHost, kind: string = "agy", checks: FakeToolUpdateChecks = new FakeToolUpdateChecks(true)): readonly [FakeProviderKindInstallation, ProviderKindsService] {
    const installation = new FakeProviderKindInstallation();
    installation.isInstalled = true;
    installation.versions = new ProviderKindVersions("1.0.0", "2.0.0");
    const adapter = new FakeProviderAdapter(kind);
    adapter.installation = installation;
    host.registry.register(adapter);
    return [installation, new ProviderKindsService(host.registry, host.providers, host.events, checks)];
  }

  private static async startAsync(host: CoreHost, kinds: ProviderKindsService, notices: RecordingProviderUpdateNotices,
    settings: FakeProviderUpdateSettings = new FakeProviderUpdateSettings(), declareWork: () => Disposable = () => new DisposableStack()): Promise<ProviderUpdates> {
    const updates = new ProviderUpdates(host.context.providerUpdates, kinds, settings, notices, host.timer, host.log, declareWork);
    await updates.startAsync();
    return updates;
  }

  private static async dueAsync(host: CoreHost, kinds: ProviderKindsService, notices: RecordingProviderUpdateNotices,
    settings: FakeProviderUpdateSettings = new FakeProviderUpdateSettings(), declareWork: () => Disposable = () => new DisposableStack()): Promise<ProviderUpdates> {
    await host.context.providerUpdates.saveAsync(new ProviderUpdateRecord("agy", "2.0.0", 0));
    host.timer.advance(day);
    const updates = await ProviderUpdatesTests.startAsync(host, kinds, notices, settings, declareWork);
    await ProviderUpdatesTests.checkAsync(kinds, updates);
    return updates;
  }

  private static async restsAgainAsync(host: CoreHost, begun: number): Promise<void> {
    while (host.timer.begun === begun)
      await host.timer.delayed;
  }

  private static async checkAsync(kinds: ProviderKindsService, updates: ProviderUpdates): Promise<void> {
    await kinds.checkUnaskedAsync();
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
