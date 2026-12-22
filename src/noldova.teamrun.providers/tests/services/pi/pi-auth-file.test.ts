/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { JsonException, type JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { InvalidOperationException, PiAuthFile, Resources } from "@noldova/teamrun.providers";

import { ActingDelayTimer } from "../../fixtures/acting-delay-timer.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";

@TestClass
export class PiAuthFileTests {
  private static readonly OWNER_ONLY: number = 0o600;
  private static readonly PERMISSION_BITS: number = 0o777;
  private static readonly SHARED: number = 0o640;

  @TestMethod
  public async readsNoEntriesWithoutAFileAndMakesTheFolderAndAnOwnerOnlyFileToChange(): Promise<void> {
    using directory = new TemporaryDirectory();
    const file = new PiAuthFile(directory.resolve("profile", "agent"));

    const missing = await file.readAsync();
    await file.changeAsync(() => false);
    const created = readFileSync(file.path, "utf8");
    const mode = statSync(file.path).mode & PiAuthFileTests.PERMISSION_BITS;
    await file.changeAsync(t => {
      t.set("anthropic", { type: "api_key", key: "!helper" });
      return true;
    });

    Assert.areEqual(0, missing.size);
    Assert.areEqual("{}", created);
    Assert.isTrue(process.platform === "win32" || mode === PiAuthFileTests.OWNER_ONLY);
    Assert.areEqual(JSON.stringify({ anthropic: { type: "api_key", key: "!helper" } }, null, 2), readFileSync(file.path, "utf8"));
    Assert.areEqual(JSON.stringify({ anthropic: { type: "api_key", key: "!helper" } }), JSON.stringify(Object.fromEntries(await file.readAsync())));
    Assert.isFalse(existsSync(`${file.path}.lock`));
  }

  @TestMethod
  public async failsAndChangesNothingWhenAnAuthFileThatIsThereCantBeRead(): Promise<void> {
    using directory = new TemporaryDirectory();
    const folder = new PiAuthFile(directory.resolve("folder"));
    mkdirSync(folder.path, { recursive: true });
    writeFileSync(join(folder.path, "kept.json"), "{}");
    const unreadable = new PiAuthFile(directory.resolve("unreadable"));
    mkdirSync(directory.resolve("unreadable"));
    const own = JSON.stringify({ openai: { type: "api_key", key: "sk-own" } });
    writeFileSync(unreadable.path, own);
    const locked = process.platform !== "win32" && process.getuid?.() !== 0;
    if (locked)
      chmodSync(unreadable.path, 0);
    let changed = 0;

    const failures = [await Assert.throwsAsync(() => folder.readAsync(), Error),
      await Assert.throwsAsync(() => folder.changeAsync(() => ++changed > 0), Error)];
    if (locked)
      failures.push(await Assert.throwsAsync(() => unreadable.changeAsync(() => ++changed > 0), Error));
    chmodSync(unreadable.path, 0o600);

    Assert.areEqual(locked ? 3 : 2, failures.length);
    Assert.areEqual(0, changed);
    Assert.areEqual(JSON.stringify(["kept.json"]), JSON.stringify(readdirSync(folder.path)));
    Assert.areEqual(own, readFileSync(unreadable.path, "utf8"));
    Assert.isFalse(existsSync(`${realpathSync(folder.path)}${Resources.piAuthLockSuffix}`));
    Assert.isFalse(existsSync(`${realpathSync(unreadable.path)}${Resources.piAuthLockSuffix}`));
  }

  @TestMethod
  public async putsAWholeNewFileInPlaceOfTheOldOneAndKeepsItsRightsItsLinkAndNothingBesideIt(): Promise<void> {
    using directory = new TemporaryDirectory();
    const file = new PiAuthFile(directory.resolve("profile"));
    const real = directory.resolve("real.json");
    mkdirSync(directory.resolve("profile"));
    writeFileSync(real, JSON.stringify({ openai: { type: "api_key", key: "made-up" } }));
    chmodSync(real, PiAuthFileTests.SHARED);
    const linked = process.platform !== "win32";
    if (linked)
      symlinkSync(real, file.path);
    else
      renameSync(real, file.path);
    const kept = realpathSync(file.path);
    writeFileSync(`${kept}${Resources.piAuthNewSuffix}`, "{\"cut");
    const before = statSync(kept, { bigint: true });

    await file.changeAsync(t => t.set("anthropic", { type: "api_key", key: "!helper" }).size > 0);
    const after = statSync(kept, { bigint: true });

    Assert.isFalse(before.ino === after.ino);
    Assert.areEqual(before.mode, after.mode);
    Assert.areEqual(linked, lstatSync(file.path).isSymbolicLink());
    Assert.areEqual(JSON.stringify(["openai", "anthropic"]), JSON.stringify([...(await file.readAsync()).keys()]));
    Assert.isFalse(existsSync(`${kept}${Resources.piAuthNewSuffix}`));
    Assert.isFalse(existsSync(`${kept}${Resources.piAuthLockSuffix}`));
  }

  @TestMethod
  public async keepsAChangeMadeWithoutTheLockWhileItWritesAndGivesUpWhenTheyDontStop(): Promise<void> {
    using directory = new TemporaryDirectory();
    const file = new PiAuthFile(directory.resolve("once"));
    const restless = new PiAuthFile(directory.resolve("always"), 3);
    let calls = 0;
    const writeOther = (path: string): void => writeFileSync(path, JSON.stringify({ other: { type: "api_key", key: "x".repeat(++calls) } }));

    await file.changeAsync(t => {
      if (calls === 0)
        writeOther(file.path);
      return t.set("anthropic", { type: "api_key", key: "!helper" }).size > 0;
    });
    calls = 0;
    const refused = await Assert.throwsAsync(() => restless.changeAsync(t => {
      writeOther(restless.path);
      return t.set("anthropic", { type: "api_key", key: "!helper" }).size > 0;
    }), InvalidOperationException);

    Assert.areEqual(JSON.stringify(["other", "anthropic"]), JSON.stringify([...(await file.readAsync()).keys()]));
    Assert.areEqual(Resources.formatPiAuthLocked(restless.path), refused.message);
    Assert.areEqual(3, calls);
    Assert.areEqual(JSON.stringify(["other"]), JSON.stringify([...(await restless.readAsync()).keys()]));
    Assert.areEqual(JSON.stringify(["auth.json"]), JSON.stringify(readdirSync(directory.resolve("always"))));
  }

  @TestMethod
  public async leavesTheOldFileWholeWhenItMayNotBeWrittenOrTheNewOneCantBe(): Promise<void> {
    using directory = new TemporaryDirectory();
    const own = JSON.stringify({ openai: { type: "api_key", key: "made-up" } });
    const blocked = new PiAuthFile(directory.resolve("blocked"));
    const readOnly = new PiAuthFile(directory.resolve("read-only"));
    for (const file of [blocked, readOnly]) {
      mkdirSync(join(file.path, ".."));
      writeFileSync(file.path, own);
    }
    mkdirSync(`${realpathSync(blocked.path)}${Resources.piAuthNewSuffix}`);
    chmodSync(readOnly.path, 0o400);
    const add = (t: Map<string, JsonValue>): boolean => t.set("anthropic", { type: "api_key", key: "!helper" }).size > 0;

    const failures = [await Assert.throwsAsync(() => blocked.changeAsync(add), Error)];
    if (process.platform === "win32" || process.getuid?.() !== 0)
      failures.push(await Assert.throwsAsync(() => readOnly.changeAsync(add), Error));
    else
      writeFileSync(readOnly.path, own);
    const texts = [blocked, readOnly].map(t => readFileSync(t.path, "utf8"));
    chmodSync(readOnly.path, PiAuthFileTests.OWNER_ONLY);

    Assert.isTrue(failures.every(t => !(t instanceof InvalidOperationException)));
    Assert.areEqual(JSON.stringify([own, own]), JSON.stringify(texts));
    Assert.isFalse(existsSync(`${realpathSync(blocked.path)}${Resources.piAuthLockSuffix}`));
    Assert.areEqual(JSON.stringify(["auth.json"]), JSON.stringify(readdirSync(directory.resolve("read-only"))));
  }

  @TestMethod
  public async readsAnEmptyFileAgainAfterAMomentSoOneBeingWrittenKeepsItsSignIns(): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("auth.json");
    writeFileSync(path, "");
    const timer = new ActingDelayTimer(() => writeFileSync(path, JSON.stringify({ openai: { type: "api_key", key: "made-up" } })));
    const file = new PiAuthFile(directory.path, 2, process.platform, renameSync, timer);

    await file.changeAsync(t => t.set("anthropic", { type: "api_key", key: "!helper" }).size > 0);

    Assert.areEqual(JSON.stringify(["openai", "anthropic"]), JSON.stringify([...(await file.readAsync()).keys()]));
    Assert.areEqual(JSON.stringify([200]), JSON.stringify(timer.delays));
  }

  @TestMethod
  public async takesAFileThatStaysEmptyAsOneWithNoEntriesOnlyUnderTheLock(): Promise<void> {
    using directory = new TemporaryDirectory();
    const timer = new ActingDelayTimer(() => undefined);
    const file = new PiAuthFile(directory.path, 1, process.platform, renameSync, timer);
    writeFileSync(file.path, "");

    await Assert.throwsAsync(() => file.readAsync(), JsonException);
    await file.changeAsync(t => t.size === 0 && t.set("anthropic", { type: "api_key", key: "!helper" }).size > 0);

    Assert.areEqual(1, timer.delays.length);
    Assert.areEqual(JSON.stringify(["anthropic"]), JSON.stringify([...(await file.readAsync()).keys()]));
  }

  @TestMethod
  public async comparesTheFileBeforeEachTryOfARenameThatWindowsRefuses(): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("auth.json");
    writeFileSync(path, "{}");
    const timer = new ActingDelayTimer(() => writeFileSync(path, JSON.stringify({ openai: { type: "api_key", key: "made-up" } })));
    let tries = 0;
    const file = new PiAuthFile(directory.path, 2, "win32", (from, to) => {
      if (++tries === 1)
        throw Object.assign(new Error("EPERM: operation not permitted, rename"), { code: "EPERM" });
      renameSync(from, to);
    }, timer);

    await file.changeAsync(t => t.set("anthropic", { type: "api_key", key: "!helper" }).size > 0);

    Assert.areEqual(JSON.stringify(["openai", "anthropic"]), JSON.stringify([...(await file.readAsync()).keys()]));
    Assert.areEqual(2, tries);
    Assert.areEqual(JSON.stringify([Resources.renameRetryFirstDelay]), JSON.stringify(timer.delays));
    Assert.areEqual(JSON.stringify(["auth.json"]), JSON.stringify(readdirSync(directory.path)));
  }

  @TestMethod
  public async waitsForPisLockOnTheFilesRealPathAndKeepsTheOtherEntries(): Promise<void> {
    using directory = new TemporaryDirectory();
    const file = new PiAuthFile(directory.path);
    writeFileSync(file.path, JSON.stringify({ "openai-codex": { type: "oauth", access: "a", refresh: "r", expires: 1 } }));
    const lock = `${realpathSync(file.path)}${Resources.piAuthLockSuffix}`;
    mkdirSync(lock);
    let lockedWhileChanging = false;

    const changing = file.changeAsync(t => {
      lockedWhileChanging = existsSync(lock);
      t.set("openai", { type: "api_key", key: "!helper" });
      return true;
    });
    await Wait.delay(150);
    const waited = !lockedWhileChanging;
    rmSync(lock, { recursive: true });
    await changing;

    Assert.isTrue(waited);
    Assert.isTrue(lockedWhileChanging);
    Assert.areEqual(JSON.stringify(["openai-codex", "openai"]), JSON.stringify([...(await file.readAsync()).keys()]));
    Assert.isFalse(existsSync(lock));
  }

  @TestMethod
  public async takesOverALockPiLeftStale(): Promise<void> {
    using directory = new TemporaryDirectory();
    const file = new PiAuthFile(directory.path);
    writeFileSync(file.path, "{}");
    const lock = `${realpathSync(file.path)}${Resources.piAuthLockSuffix}`;
    mkdirSync(lock);
    const old = new Date(Date.now() - Resources.piAuthStaleTime - 5000);
    utimesSync(lock, old, old);

    await file.changeAsync(t => {
      t.set("anthropic", { type: "api_key", key: "!helper" });
      return true;
    });

    Assert.areEqual(JSON.stringify(["anthropic"]), JSON.stringify([...(await file.readAsync()).keys()]));
    Assert.isFalse(existsSync(lock));
  }

  @TestMethod
  public async givesUpWhenTheLockStaysTakenOrCantBeReadAndLeavesTheFile(): Promise<void> {
    using directory = new TemporaryDirectory();
    const held = new PiAuthFile(directory.resolve("held"), 2);
    const dangling = new PiAuthFile(directory.resolve("dangling"), 2);
    for (const file of [held, dangling]) {
      mkdirSync(join(file.path, ".."), { recursive: true });
      writeFileSync(file.path, "{}");
    }
    mkdirSync(`${realpathSync(held.path)}${Resources.piAuthLockSuffix}`);
    const gone = directory.resolve("gone");
    mkdirSync(gone);
    symlinkSync(gone, `${realpathSync(dangling.path)}${Resources.piAuthLockSuffix}`, "junction");
    rmSync(gone, { recursive: true });
    let changed = 0;

    const failures = [await Assert.throwsAsync(() => held.changeAsync(() => ++changed > 0), InvalidOperationException),
      await Assert.throwsAsync(() => dangling.changeAsync(() => ++changed > 0), InvalidOperationException)];

    Assert.areEqual(JSON.stringify([Resources.formatPiAuthLocked(held.path), Resources.formatPiAuthLocked(dangling.path)]),
      JSON.stringify(failures.map(t => t.message)));
    Assert.areEqual(0, changed);
    Assert.areEqual("{}", readFileSync(held.path, "utf8"));
  }
}
