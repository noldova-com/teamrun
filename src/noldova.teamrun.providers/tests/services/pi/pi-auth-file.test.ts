/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { InvalidOperationException, PiAuthFile, Resources } from "@noldova/teamrun.providers";

import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";

@TestClass
export class PiAuthFileTests {
  private static readonly OWNER_ONLY: number = 0o600;
  private static readonly PERMISSION_BITS: number = 0o777;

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
