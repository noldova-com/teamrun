/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmdirSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ModelListWaits, Resources as CoreResources, SecretWaitStoppedException } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { ApiKeyVendor, AuthStatus, ModelListSource, Provider } from "@noldova/teamrun.protocol";
import { PiApiKeys, type PiKeyHold, ProviderStoppedException, Resources, SignInException } from "@noldova/teamrun.providers";

import { GateStep } from "../../fixtures/gate-step.fixture.js";
import { HeldSecretWait } from "../../fixtures/held-secret-wait.fixture.js";
import { KeyCommandRun } from "../../fixtures/key-command-run.fixture.js";
import { NamedApiKeys } from "../../fixtures/named-api-keys.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";

@TestClass
export class PiApiKeysTests {
  private static readonly OWN: string = JSON.stringify({ type: "oauth", access: "a", refresh: "r", expires: 1 });
  private static readonly OWN_HELPER: string = "!node '/home/person/bin/print-api-key.js' 4100 '/home/person/token'";

  @TestMethod
  public async keepsOneEntryThatRunsTheHelperWhileAnyProcessHoldsTheProvidersKeyAndRemovesOnlyItAfterTheLast(): Promise<void> {
    using directory = new TemporaryDirectory();
    const provider = PiApiKeysTests.provider(directory, "pi-1").withApiKey("k1");
    PiApiKeysTests.writeAuth(provider, { "openai-codex": JSON.parse(PiApiKeysTests.OWN) as unknown, note: "text" });
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));

    const [first, second] = await Promise.all([keys.holdAsync(provider), keys.holdAsync(provider)]);
    const written = PiApiKeysTests.readAuth(provider);
    const key = PiApiKeysTests.keyOf(provider, "anthropic");
    const read = await KeyCommandRun.runAsync(key.slice(1), KeyCommandRun.posixShell);
    await keys.releaseAsync(first);
    const afterOne = Object.keys(PiApiKeysTests.readAuth(provider));
    await keys.releaseAsync(second);
    await keys.releaseAsync(second);
    await keys.releaseAsync(null);
    await keys.releaseAsync(undefined);

    Assert.isTrue(first === second);
    Assert.areEqual("api_key", (written["anthropic"] as Record<string, unknown>)["type"]);
    Assert.isTrue(key.startsWith("!") && key.includes(Resources.apiKeyScriptName) && key.includes(PiApiKeysTests.markerOf(directory)));
    Assert.isFalse(key.includes(NamedApiKeys.valueOf("k1")));
    Assert.areEqual(`0|${NamedApiKeys.valueOf("k1")}`, read);
    Assert.areEqual(JSON.stringify(["openai-codex", "note", "anthropic"]), JSON.stringify(afterOne));
    Assert.areEqual(JSON.stringify(["openai-codex", "note"]), JSON.stringify(Object.keys(PiApiKeysTests.readAuth(provider))));
    Assert.areEqual("1|", await KeyCommandRun.runAsync(key.slice(1), KeyCommandRun.posixShell));
    Assert.areEqual(0, PiApiKeysTests.tokenFolders(directory));
  }

  @TestMethod
  public async writesAnOpenAiKeyUnderOpenAiAndDropsTheEntryItLeftForAnotherVendor(): Promise<void> {
    using directory = new TemporaryDirectory();
    const apiKeys = new NamedApiKeys();
    apiKeys.vendors.set("k2", ApiKeyVendor.OpenAI);
    const provider = PiApiKeysTests.provider(directory, "pi-1").withApiKey("k2");
    PiApiKeysTests.writeAuth(provider, { anthropic: { type: "api_key", key: PiApiKeysTests.leftover(directory) } });
    const keys = new PiApiKeys(apiKeys, directory.resolve("keys"));

    const hold = await keys.holdAsync(provider);
    const held = Object.keys(PiApiKeysTests.readAuth(provider));
    await keys.releaseAsync(hold);

    Assert.areEqual(JSON.stringify(["openai"]), JSON.stringify(held));
    Assert.areEqual("{}", JSON.stringify(PiApiKeysTests.readAuth(provider)));
  }

  @TestMethod
  public async refusesToReplaceThePersonsOwnSignInOrOwnHelperOfTheSameNameForTheKeysVendorAndGrantsNothing(): Promise<void> {
    using directory = new TemporaryDirectory();
    const provider = PiApiKeysTests.provider(directory, "pi-1").withApiKey("k1");
    const helper = PiApiKeysTests.provider(directory, "pi-2").withApiKey("k1");
    PiApiKeysTests.writeAuth(provider, { anthropic: JSON.parse(PiApiKeysTests.OWN) as unknown });
    PiApiKeysTests.writeAuth(helper, { anthropic: { type: "api_key", key: PiApiKeysTests.OWN_HELPER } });
    const before = [PiApiKeysTests.textOf(provider), PiApiKeysTests.textOf(helper)];
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));

    const refused = await Promise.all([Assert.throwsAsync(() => keys.holdAsync(provider), SignInException),
      Assert.throwsAsync(() => keys.holdAsync(provider), SignInException), Assert.throwsAsync(() => keys.holdAsync(helper), SignInException)]);
    const afterRefusal = [PiApiKeysTests.textOf(provider), PiApiKeysTests.textOf(helper)];
    PiApiKeysTests.writeAuth(provider, {});
    const later = await keys.holdAsync(provider);
    const laterEntries = Object.keys(PiApiKeysTests.readAuth(provider));
    await keys.releaseAsync(later);

    Assert.areEqual(JSON.stringify(Array<string>(3).fill(Resources.formatPiOwnSignIn("anthropic"))), JSON.stringify(refused.map(t => t.message)));
    Assert.areEqual(JSON.stringify(before), JSON.stringify(afterRefusal));
    Assert.areEqual(JSON.stringify(["anthropic"]), JSON.stringify(laterEntries));
    Assert.areEqual(0, PiApiKeysTests.tokenFolders(directory));
  }

  @TestMethod
  public async removesOnlyWhatTeamRunLeftInItsOwnKeyFolderForAProviderWithoutAKeyAndOtherwiseLeavesTheProfileAlone(): Promise<void> {
    using directory = new TemporaryDirectory();
    const left = PiApiKeysTests.provider(directory, "pi-1");
    const plain = PiApiKeysTests.provider(directory, "pi-2");
    const empty = PiApiKeysTests.provider(directory, "pi-3");
    PiApiKeysTests.writeAuth(left, { anthropic: { type: "api_key", key: PiApiKeysTests.leftover(directory) }, openai: { type: "api_key", key: "sk-own" } });
    PiApiKeysTests.writeAuth(plain, { openai: { type: "api_key", key: "!pass show openai" }, anthropic: { type: "api_key", key: PiApiKeysTests.OWN_HELPER },
      other: { type: "api_key" }, text: "note" });
    const plainBefore = PiApiKeysTests.textOf(plain);
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));

    const holds: (PiKeyHold | null)[] = [];
    for (const provider of [left, plain, empty, null])
      holds.push(await keys.holdAsync(provider));
    for (const hold of holds)
      await keys.releaseAsync(hold);
    const keyless = await new PiApiKeys(null, directory.resolve("keys")).holdAsync(PiApiKeysTests.provider(directory, "pi-5").withApiKey("k1"));

    Assert.areEqual(JSON.stringify({ openai: { type: "api_key", key: "sk-own" } }), JSON.stringify(PiApiKeysTests.readAuth(left)));
    Assert.areEqual(plainBefore, PiApiKeysTests.textOf(plain));
    Assert.isFalse(existsSync(join(empty.profileDir, "auth.json")));
    Assert.isNull(holds[3]);
    Assert.isNull(keyless);
    Assert.isFalse(existsSync(join(directory.resolve("pi-5"), "auth.json")));
  }

  @TestMethod
  public async readsTheLiveRowAtEachRequestSoAChangedKeyServesNothingAndRefusesToHoldAKeyTheRowNoLongerHas(): Promise<void> {
    using directory = new TemporaryDirectory();
    const apiKeys = new NamedApiKeys();
    const provider = PiApiKeysTests.provider(directory, "pi-1").withApiKey("k1");
    const keys = new PiApiKeys(apiKeys, directory.resolve("keys"));

    const hold = await keys.holdAsync(provider);
    const key = PiApiKeysTests.keyOf(provider, "anthropic");
    const before = await KeyCommandRun.runAsync(key.slice(1), KeyCommandRun.posixShell);
    apiKeys.changed.add(provider.id);
    const after = await KeyCommandRun.runAsync(key.slice(1), KeyCommandRun.posixShell);
    await keys.releaseAsync(hold);
    const refused = await Assert.throwsAsync(() => keys.holdAsync(provider), ProviderStoppedException);

    Assert.areEqual(`0|${NamedApiKeys.valueOf("k1")}`, before);
    Assert.areEqual("1|", after);
    Assert.areEqual(Resources.piProviderReleased, refused.message);
    Assert.areEqual("{}", JSON.stringify(PiApiKeysTests.readAuth(provider)));
    Assert.areEqual(0, PiApiKeysTests.tokenFolders(directory));
  }

  @TestMethod
  public async saysNothingOfTheKeyringToAnyCallerWhileOnlyTheAuthFileIsLocked(): Promise<void> {
    using directory = new TemporaryDirectory();
    const keyed = PiApiKeysTests.provider(directory, "pi-1").withApiKey("k1");
    const plain = PiApiKeysTests.provider(directory, "pi-2");
    PiApiKeysTests.writeAuth(keyed, {});
    PiApiKeysTests.writeAuth(plain, { anthropic: { type: "api_key", key: PiApiKeysTests.leftover(directory) } });
    const locks = [keyed, plain].map(t => PiApiKeysTests.lockOf(t));
    for (const lock of locks)
      mkdirSync(lock);
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));
    const waits = [0, 1, 2, 3].map(() => new HeldSecretWait());

    const holding = waits.map((t, i) => keys.holdAsync(i < 2 ? keyed : plain, t.wait));
    await new Promise<void>(resolve => setImmediate(resolve));
    const pending = waits.map(t => t.pending);
    for (const wait of waits)
      await wait.tellAsync();
    const isLocked = Object.keys(PiApiKeysTests.readAuth(plain)).length === 1 && Object.keys(PiApiKeysTests.readAuth(keyed)).length === 0;
    for (const lock of locks)
      rmdirSync(lock);
    const holds = await Promise.all(holding);
    const written = [keyed, plain].map(t => Object.keys(PiApiKeysTests.readAuth(t)).length);
    for (const hold of holds)
      await keys.releaseAsync(hold);

    Assert.isTrue(isLocked);
    Assert.areEqual("0,0,0,0", pending.join());
    Assert.areEqual("0,0,0,0", waits.map(t => t.told.length).join());
    Assert.areEqual("1,0", written.join());
  }

  @TestMethod
  public async endsTheKeyringsWaitWithTheKeysReadThoughTheAuthFileIsStillLocked(): Promise<void> {
    using directory = new TemporaryDirectory();
    const provider = PiApiKeysTests.provider(directory, "pi-1").withApiKey("k1");
    PiApiKeysTests.writeAuth(provider, {});
    const lock = PiApiKeysTests.lockOf(provider);
    mkdirSync(lock);
    const apiKeys = new NamedApiKeys();
    const gate = new GateStep();
    apiKeys.beforeRead = () => gate.opened;
    const keys = new PiApiKeys(apiKeys, directory.resolve("keys"));
    const timer = new ManualTimer();
    const waits = new ModelListWaits({ publish: () => undefined }, timer);
    const wait = waits.waitOf(new ModelListSource(provider.id, null));

    const first = keys.holdAsync(provider, wait);
    await Wait.until(() => timer.pending === 1, "The key read did not begin.");
    timer.advance(CoreResources.secretWaitDelay);
    await new Promise<void>(resolve => setImmediate(resolve));
    const during = waits.list().length;
    gate.open();
    await new Promise<void>(resolve => setImmediate(resolve));
    const after = waits.list().length;
    const second = keys.holdAsync(provider, wait);
    await new Promise<void>(resolve => setImmediate(resolve));
    const joined = timer.pending;
    const isLocked = Object.keys(PiApiKeysTests.readAuth(provider)).length === 0;
    rmdirSync(lock);
    for (const hold of await Promise.all([first, second]))
      await keys.releaseAsync(hold);

    Assert.isTrue(isLocked);
    Assert.areEqual("1 0 0", `${during} ${after} ${joined}`);
  }

  @TestMethod
  public async givesAHoldBackWhenItsTurnIsStoppedWhileTheKeyIsReadAndKeepsItForAnotherThatStillWaits(): Promise<void> {
    using directory = new TemporaryDirectory();
    const apiKeys = new NamedApiKeys();
    const gate = new GateStep();
    apiKeys.beforeRead = () => gate.opened;
    const provider = PiApiKeysTests.provider(directory, "pi-1").withApiKey("k1");
    const keys = new PiApiKeys(apiKeys, directory.resolve("keys"));
    const stopped = new HeldSecretWait();
    const staying = new HeldSecretWait();

    const ending = Assert.throwsAsync(() => keys.holdAsync(provider, stopped.wait), SecretWaitStoppedException);
    const holding = keys.holdAsync(provider, staying.wait);
    await Wait.until(() => stopped.pending === 1 && staying.pending === 1, "The waits did not begin.");
    await stopped.tellAsync();
    await staying.tellAsync();
    stopped.stop();
    await ending;
    gate.open();
    const hold = await holding;
    const read = await KeyCommandRun.runAsync(PiApiKeysTests.keyOf(provider, "anthropic").slice(1), KeyCommandRun.posixShell);
    await keys.releaseAsync(hold);

    Assert.areEqual("1 1", `${stopped.told.length} ${staying.told.length}`);
    Assert.areEqual(`0|${NamedApiKeys.valueOf("k1")}`, read);
    Assert.areEqual("{}", JSON.stringify(PiApiKeysTests.readAuth(provider)));
    Assert.areEqual(0, PiApiKeysTests.tokenFolders(directory));
  }

  @TestMethod
  public async leavesAnEntrySomeoneElseWroteMeanwhileWhenTheLastProcessEnds(): Promise<void> {
    using directory = new TemporaryDirectory();
    const provider = PiApiKeysTests.provider(directory, "pi-1").withApiKey("k1");
    const removed = PiApiKeysTests.provider(directory, "pi-2").withApiKey("k2");
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));
    const holds = [await keys.holdAsync(provider), await keys.holdAsync(removed)];
    PiApiKeysTests.writeAuth(provider, { anthropic: JSON.parse(PiApiKeysTests.OWN) as unknown });
    PiApiKeysTests.writeAuth(removed, {});

    for (const hold of holds)
      await keys.releaseAsync(hold);

    Assert.areEqual(PiApiKeysTests.OWN, JSON.stringify(PiApiKeysTests.readAuth(provider)["anthropic"]));
    Assert.areEqual("{}", JSON.stringify(PiApiKeysTests.readAuth(removed)));
    Assert.areEqual(0, PiApiKeysTests.tokenFolders(directory));
  }

  @TestMethod
  public async dropsTheProvidersHoldsAtOnceSoAKeySwitchedWhileAnOldProcessStillStopsServesOnlyTheNewKeyAndADetachServesNone(): Promise<void> {
    using directory = new TemporaryDirectory();
    const provider = PiApiKeysTests.provider(directory, "pi-1");
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));
    const old = await keys.holdAsync(provider.withApiKey("k1"));
    await keys.holdAsync(provider.withApiKey("k1"));
    const oldKey = PiApiKeysTests.keyOf(provider, "anthropic");

    await keys.dropAsync(provider.withApiKey("k1"));
    const afterDrop = JSON.stringify(PiApiKeysTests.readAuth(provider));
    const oldAfterDrop = await KeyCommandRun.runAsync(oldKey.slice(1), KeyCommandRun.posixShell);
    const switched = await keys.holdAsync(provider.withApiKey("k2"));
    const newKey = PiApiKeysTests.keyOf(provider, "anthropic");
    await keys.releaseAsync(old);
    await keys.releaseAsync(old);
    const newRead = await KeyCommandRun.runAsync(newKey.slice(1), KeyCommandRun.posixShell);
    await keys.dropAsync(provider.withApiKey("k2"));
    const detached = await keys.holdAsync(provider);
    const afterDetach = JSON.stringify(PiApiKeysTests.readAuth(provider));
    const newAfterDetach = await KeyCommandRun.runAsync(newKey.slice(1), KeyCommandRun.posixShell);
    await keys.releaseAsync(switched);
    await keys.dropAsync(provider);
    await keys.releaseAsync(detached);

    Assert.areEqual("{}", afterDrop);
    Assert.areEqual("1|", oldAfterDrop);
    Assert.isFalse(old === switched);
    Assert.areNotEqual(oldKey, newKey);
    Assert.areEqual(`0|${NamedApiKeys.valueOf("k2")}`, newRead);
    Assert.areEqual("{}", afterDetach);
    Assert.areEqual("1|", newAfterDetach);
    Assert.areEqual(0, PiApiKeysTests.tokenFolders(directory));
  }

  @TestMethod
  public async dropsWhatTeamRunLeftOnlyWithKeysAndKeepsAHoldMadeWhileItDrops(): Promise<void> {
    using directory = new TemporaryDirectory();
    const provider = PiApiKeysTests.provider(directory, "pi-1").withApiKey("k1");
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));
    PiApiKeysTests.writeAuth(provider, { anthropic: { type: "api_key", key: PiApiKeysTests.leftover(directory) } });

    await new PiApiKeys(null, directory.resolve("keys")).dropAsync(provider);
    const keyless = PiApiKeysTests.keyOf(provider, "anthropic");
    await keys.dropAsync(provider);
    const dropped = JSON.stringify(PiApiKeysTests.readAuth(provider));
    const first = await keys.holdAsync(provider);
    const dropping = keys.dropAsync(provider);
    const second = await keys.holdAsync(provider);
    await dropping;
    const kept = PiApiKeysTests.keyOf(provider, "anthropic");
    const read = await KeyCommandRun.runAsync(kept.slice(1), KeyCommandRun.posixShell);
    await keys.releaseAsync(first);
    await keys.releaseAsync(second);

    Assert.areEqual(PiApiKeysTests.leftover(directory), keyless);
    Assert.areEqual("{}", dropped);
    Assert.isFalse(first === second);
    Assert.areEqual(`0|${NamedApiKeys.valueOf("k1")}`, read);
    Assert.areEqual("{}", JSON.stringify(PiApiKeysTests.readAuth(provider)));
  }

  @TestMethod
  public async dropsAHoldWhoseSetUpFailsAndLeavesThePersonsOwnSignIn(): Promise<void> {
    using directory = new TemporaryDirectory();
    const provider = PiApiKeysTests.provider(directory, "pi-1").withApiKey("k1");
    PiApiKeysTests.writeAuth(provider, { anthropic: JSON.parse(PiApiKeysTests.OWN) as unknown });
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));

    const holding = keys.holdAsync(provider);
    const dropping = keys.dropAsync(provider);
    const refused = await Assert.throwsAsync(() => holding, SignInException);
    await dropping;

    Assert.areEqual(Resources.formatPiOwnSignIn("anthropic"), refused.message);
    Assert.areEqual(PiApiKeysTests.OWN, JSON.stringify(PiApiKeysTests.readAuth(provider)["anthropic"]));
  }

  @TestMethod
  public async keepsTheEntryOfAKeyedHoldThatAnUnkeyedHoldOfTheSameProfileHeldBackBeforeItsSweepWroteMeanwhile(): Promise<void> {
    using directory = new TemporaryDirectory();
    const apiKeys = new NamedApiKeys();
    const gate = new GateStep();
    apiKeys.beforeVendor = t => Object.isNull(t.apiKeyId) ? gate.opened : Promise.resolve();
    const provider = PiApiKeysTests.provider(directory, "pi-1");
    PiApiKeysTests.writeAuth(provider, { anthropic: { type: "api_key", key: PiApiKeysTests.leftover(directory) } });
    const keys = new PiApiKeys(apiKeys, directory.resolve("keys"));

    const unkeyed = keys.holdAsync(provider);
    const keyed = await keys.holdAsync(provider.withApiKey("k1"));
    gate.open();
    const plain = await unkeyed;
    const read = await KeyCommandRun.runAsync(PiApiKeysTests.keyOf(provider, "anthropic").slice(1), KeyCommandRun.posixShell);
    await keys.releaseAsync(plain);
    await keys.releaseAsync(keyed);

    Assert.isFalse(plain === keyed);
    Assert.areEqual(`0|${NamedApiKeys.valueOf("k1")}`, read);
    Assert.areEqual("{}", JSON.stringify(PiApiKeysTests.readAuth(provider)));
    Assert.areEqual(0, PiApiKeysTests.tokenFolders(directory));
  }

  @TestMethod
  public async keepsTheEntryOfAnotherProvidersHoldOnTheSameFolderThroughADrop(): Promise<void> {
    using directory = new TemporaryDirectory();
    const dropped = PiApiKeysTests.provider(directory, "pi-1");
    const sharing = new Provider("pi-2", "pi", "Home", dropped.profileDir, AuthStatus.Unknown, null, null, null, null, "2026-11-01T00:00:00.000Z")
      .withApiKey("k2");
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));
    const hold = await keys.holdAsync(sharing);

    await keys.dropAsync(dropped);
    const read = await KeyCommandRun.runAsync(PiApiKeysTests.keyOf(dropped, "anthropic").slice(1), KeyCommandRun.posixShell);
    await keys.releaseAsync(hold);

    Assert.areEqual(`0|${NamedApiKeys.valueOf("k2")}`, read);
    Assert.areEqual("{}", JSON.stringify(PiApiKeysTests.readAuth(dropped)));
  }

  @TestMethod
  public async removesTheLeftoverOfADroppedProviderWhileOnlyAnotherProfileIsHeld(): Promise<void> {
    using directory = new TemporaryDirectory();
    const dropped = PiApiKeysTests.provider(directory, "pi-1").withApiKey("k1");
    const other = PiApiKeysTests.provider(directory, "pi-2").withApiKey("k2");
    PiApiKeysTests.writeAuth(dropped, { anthropic: { type: "api_key", key: PiApiKeysTests.leftover(directory) } });
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));
    const hold = await keys.holdAsync(other);

    await keys.dropAsync(dropped);
    const left = JSON.stringify(PiApiKeysTests.readAuth(dropped));
    const read = await KeyCommandRun.runAsync(PiApiKeysTests.keyOf(other, "anthropic").slice(1), KeyCommandRun.posixShell);
    await keys.releaseAsync(hold);

    Assert.areEqual("{}", left);
    Assert.areEqual(`0|${NamedApiKeys.valueOf("k2")}`, read);
  }

  @TestMethod
  public async endsEveryHoldAsItClosesWaitsForAReleaseAndADropUnderWayAndChangesNoFileAfterwards(): Promise<void> {
    using directory = new TemporaryDirectory();
    const released = PiApiKeysTests.provider(directory, "pi-1").withApiKey("k1");
    const dropped = PiApiKeysTests.provider(directory, "pi-2").withApiKey("k1");
    const held = PiApiKeysTests.provider(directory, "pi-3").withApiKey("k1");
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));
    const hold = await keys.holdAsync(released);
    await keys.holdAsync(dropped);
    const last = await keys.holdAsync(held);
    const locks = [released, dropped].map(t => PiApiKeysTests.lockOf(t));
    for (const lock of locks)
      mkdirSync(lock);
    let closed = false;

    const ending = [keys.releaseAsync(hold), keys.dropAsync(dropped)];
    const closing = keys.closeAsync().then(() => {
      closed = true;
    });
    await Wait.until(() => Object.keys(PiApiKeysTests.readAuth(held)).length === 0, "The held provider's entry stayed.");
    for (const lock of locks) {
      await Wait.delay(100);
      Assert.isFalse(closed);
      rmdirSync(lock);
    }
    await closing;
    const left = [released, dropped, held].map(t => PiApiKeysTests.textOf(t));
    await Promise.all(ending);
    PiApiKeysTests.writeAuth(held, { anthropic: { type: "api_key", key: PiApiKeysTests.leftover(directory) } });
    await keys.releaseAsync(last);
    await keys.dropAsync(held);
    const refused = await Assert.throwsAsync(() => keys.holdAsync(held), ProviderStoppedException);

    Assert.areEqual(JSON.stringify(["{}", "{}", "{}"]), JSON.stringify(left));
    Assert.areEqual(PiApiKeysTests.leftover(directory), PiApiKeysTests.keyOf(held, "anthropic"));
    Assert.areEqual(Resources.piStopped, refused.message);
    Assert.areEqual(0, PiApiKeysTests.tokenFolders(directory));
  }

  @TestMethod
  public async saysThatAnEntryCouldntBeRemovedAsItClosesOnlyOnceTheOthersAreGone(): Promise<void> {
    using directory = new TemporaryDirectory();
    const broken = PiApiKeysTests.provider(directory, "pi-1").withApiKey("k1");
    const other = PiApiKeysTests.provider(directory, "pi-2").withApiKey("k2");
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));
    await keys.holdAsync(broken);
    await keys.holdAsync(other);
    writeFileSync(join(broken.profileDir, "auth.json"), "{\"anthropic\": {");

    await Assert.throwsAsync(() => keys.closeAsync(), JsonException);

    Assert.areEqual("{}", PiApiKeysTests.textOf(other));
    Assert.areEqual(0, PiApiKeysTests.tokenFolders(directory));
  }

  @TestMethod
  public async checksAnAuthFileItCantParseWithoutTheLockAgainUnderItAndFailsOnOneItCantRead(): Promise<void> {
    using directory = new TemporaryDirectory();
    const partial = PiApiKeysTests.provider(directory, "pi-1");
    const folder = PiApiKeysTests.provider(directory, "pi-2");
    writeFileSync(join(partial.profileDir, "auth.json"), "{\"anthropic\": {");
    mkdirSync(join(folder.profileDir, "auth.json"));
    const parsedLock = PiApiKeysTests.leaveStaleLock(partial);
    const unreadLock = PiApiKeysTests.leaveStaleLock(folder);
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));

    const parsed = await Assert.throwsAsync(() => keys.holdAsync(partial), JsonException);
    const unread = await Assert.throwsAsync(() => keys.dropAsync(folder), Error);

    Assert.isTrue(parsed.message.length > 0);
    Assert.isFalse(unread instanceof JsonException);
    Assert.areEqual("{\"anthropic\": {", PiApiKeysTests.textOf(partial));
    Assert.areEqual("false true", `${existsSync(parsedLock)} ${existsSync(unreadLock)}`);
  }

  @TestMethod
  public async looksAgainUnderTheLockAtAnAuthFileThatIsEmptyWithoutIt(): Promise<void> {
    using directory = new TemporaryDirectory();
    const provider = PiApiKeysTests.provider(directory, "pi-1");
    writeFileSync(join(provider.profileDir, "auth.json"), "");
    const lock = PiApiKeysTests.leaveStaleLock(provider);
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));

    await keys.dropAsync(provider);

    Assert.isFalse(existsSync(lock));
    Assert.areEqual("", PiApiKeysTests.textOf(provider));
  }

  private static provider(directory: TemporaryDirectory, id: string): Provider {
    const folder = directory.resolve(id);
    mkdirSync(folder, { recursive: true });
    return new Provider(id, "pi", "Work", folder, AuthStatus.Unknown, null, null, null, null, "2026-11-01T00:00:00.000Z");
  }

  private static leaveStaleLock(provider: Provider): string {
    const lock = PiApiKeysTests.lockOf(provider);
    mkdirSync(lock);
    const old = new Date(Date.now() - Resources.piAuthStaleTime - 5000);
    utimesSync(lock, old, old);
    return lock;
  }

  private static lockOf(provider: Provider): string {
    return `${realpathSync(join(provider.profileDir, "auth.json"))}${Resources.piAuthLockSuffix}`;
  }

  private static markerOf(directory: TemporaryDirectory): string {
    return Resources.formatPiKeyMarker(join(directory.resolve("keys"), Resources.apiKeyFolderPrefix));
  }

  private static leftover(directory: TemporaryDirectory): string {
    const tokenFile = join(directory.resolve("keys"), `${Resources.apiKeyFolderPrefix}old`, "token");
    return `!node '${Resources.apiKeyScriptName}' 4100 ${Resources.formatPiKeyMarker(tokenFile)}'`;
  }

  private static tokenFolders(directory: TemporaryDirectory): number {
    return readdirSync(directory.resolve("keys")).filter(t => t.startsWith(Resources.apiKeyFolderPrefix)).length;
  }

  private static writeAuth(provider: Provider, entries: Readonly<Record<string, unknown>>): void {
    writeFileSync(join(provider.profileDir, "auth.json"), JSON.stringify(entries));
  }

  private static textOf(provider: Provider): string {
    return readFileSync(join(provider.profileDir, "auth.json"), "utf8");
  }

  private static readAuth(provider: Provider): Record<string, unknown> {
    return JSON.parse(PiApiKeysTests.textOf(provider)) as Record<string, unknown>;
  }

  private static keyOf(provider: Provider, credential: string): string {
    return String((PiApiKeysTests.readAuth(provider)[credential] as Record<string, unknown>)["key"]);
  }
}
