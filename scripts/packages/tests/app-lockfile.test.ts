/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";

import { AppLockfile } from "../app-lockfile.ts";
import { LockfileSample } from "./fixtures/lockfile-sample.fixture.ts";

const folders: string[] = [];

const OWN = "@noldova/teamrun.core";
const ARCHIVES_START = "file:../_packages/";
const OWN_LOCATION = `node_modules/${OWN}`;
const WINDOW = "src/window";

const entry = (name: string, version: string = "1.0.0", integrity: string = `sha512-${name}`): Readonly<Record<string, string>> =>
  ({ version, resolved: `https://registry.npmjs.org/${name}/-/${name}-${version}.tgz`, integrity });

const ownEntry = (dependencies: Readonly<Record<string, string>>, name: string = OWN): Readonly<Record<string, unknown>> =>
  ({ version: "0.0.1", resolved: `${ARCHIVES_START}${name.replace("@", "").replace("/", "-")}-0.0.1.tgz`, dependencies });

const lockedPackages: Readonly<Record<string, unknown>> = { "node_modules/a": entry("a"), "node_modules/b": entry("b") };

const write = (file: string, value: unknown): void => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(value));
};

const findUnlockedAsync = async (sample: {
  readonly locked?: Readonly<Record<string, unknown>>;
  readonly installed?: Readonly<Record<string, unknown>>;
  readonly archives?: Readonly<Record<string, unknown>>;
}): Promise<string> => {
  const app = mkdtempSync(path.join(tmpdir(), "app-lockfile-"));
  folders.push(app);
  const locked = path.join(app, "package-lock.json");
  const installed = path.join(app, "node_modules", ".package-lock.json");
  write(locked, { packages: { "": {}, ...sample.locked ?? lockedPackages } });
  write(installed, { packages: sample.installed ?? lockedPackages });
  for (const [location, manifest] of Object.entries(sample.archives ?? {}))
    write(path.join(app, location, "package.json"), manifest);

  return (await new AppLockfile(new Set([OWN]), ARCHIVES_START).findUnlockedAsync(locked, installed)).join(", ");
};

describe("AppLockfile", () => {
  const lockfiles = new LockfileSample(new AppLockfile(new Set([OWN]), ARCHIVES_START));

  afterEach(() => {
    for (const folder of folders.splice(0))
      rmSync(folder, { recursive: true, force: true });
    lockfiles.remove();
  });

  it("leaves nothing unlocked after an install of exactly what the app's lockfile locks", async () => {
    assert.equal(await findUnlockedAsync({}), "");
  });

  it("finds a package the app's lockfile doesn't hold", async () => {
    assert.equal(await findUnlockedAsync({ installed: { ...lockedPackages, "node_modules/c": entry("c") } }), "node_modules/c");
  });

  it("finds a package installed at another version than the app's lockfile's", async () => {
    assert.equal(await findUnlockedAsync({ installed: { ...lockedPackages, "node_modules/a": { ...entry("a"), version: "1.0.1" } } }), "node_modules/a");
  });

  it("finds a package of the same version and integrity installed from another source than the app's lockfile's", async () => {
    assert.equal(await findUnlockedAsync({ installed: { ...lockedPackages, "node_modules/a": { ...entry("a"), resolved: "git+https://example.com/a.git#0123456" } } }),
      "node_modules/a");
  });

  it("finds a package installed with another integrity than the app's lockfile's", async () => {
    assert.equal(await findUnlockedAsync({ installed: { ...lockedPackages, "node_modules/b": entry("b", "1.0.0", "sha512-other") } }), "node_modules/b");
  });

  it("doesn't compare a TeamRun package's archive entry, whose checksum the lockfile leaves out, but compares the packages installed inside it", async () => {
    const own = ownEntry({ a: "1.0.0" });
    const nested = `${OWN_LOCATION}/node_modules/c`;

    assert.equal(await findUnlockedAsync({
      locked: { ...lockedPackages, [OWN_LOCATION]: own },
      installed: { ...lockedPackages, [OWN_LOCATION]: { ...own, integrity: "sha512-built" }, [nested]: entry("c") },
      archives: { [OWN_LOCATION]: { name: OWN, version: "0.0.1", dependencies: { a: "1.0.0" } } }
    }), nested);
  });

  it("compares a package whose name only starts with a TeamRun package's", async () => {
    assert.equal(await findUnlockedAsync({ installed: { ...lockedPackages, [`${OWN_LOCATION}-other`]: entry("other") } }), `${OWN_LOCATION}-other`);
  });

  it("finds a TeamRun package whose archive depends on a package its lockfile entry doesn't", async () => {
    const own = ownEntry({ a: "1.0.0" });

    assert.equal(await findUnlockedAsync({
      locked: { ...lockedPackages, [OWN_LOCATION]: own },
      installed: { ...lockedPackages, [OWN_LOCATION]: own },
      archives: { [OWN_LOCATION]: { name: OWN, version: "0.0.1", dependencies: { a: "1.0.0", c: "1.0.0" } } }
    }), OWN_LOCATION);
  });

  it("finds a TeamRun package whose archive takes a peer at another range than its lockfile entry's", async () => {
    const own = { ...ownEntry({ a: "1.0.0" }), peerDependencies: { b: ">=1.0.0 <2.0.0" } };

    assert.equal(await findUnlockedAsync({
      locked: { ...lockedPackages, [OWN_LOCATION]: own },
      installed: { ...lockedPackages, [OWN_LOCATION]: own },
      archives: { [OWN_LOCATION]: { name: OWN, version: "0.0.1", dependencies: { a: "1.0.0" }, peerDependencies: { b: ">=1.0.0 <3.0.0" } } }
    }), OWN_LOCATION);
  });

  it("finds a TeamRun package the app's lockfile locks but the install didn't put in place", async () => {
    assert.equal(await findUnlockedAsync({ locked: { ...lockedPackages, [OWN_LOCATION]: ownEntry({ a: "1.0.0" }) } }), OWN_LOCATION);
  });

  it("finds, once, a lockfile entry that still resolves to the archive of a package this checkout no longer has", async () => {
    const removed = "@noldova/teamrun.removed";
    const location = `node_modules/${removed}`;

    assert.equal(await findUnlockedAsync({
      locked: { ...lockedPackages, [location]: ownEntry({}, removed) },
      installed: { ...lockedPackages, [location]: { ...ownEntry({}, removed), integrity: "sha512-built" } }
    }), location);
  });

  it("names each package a pin moved off its locked version, and takes its entries out of the lockfile, nested ones too, so npm locks it anew", async () => {
    assert.equal(await lockfiles.releaseAsync({ ...lockedPackages, "node_modules/b/node_modules/a": entry("a"), [WINDOW]: {} },
      new Map([["", { dependencies: { a: "1.1.0", b: "1.0.0" } }]])), "named: [] a@1.1.0; kept: , node_modules/b, src/window");
  });

  it("takes the TeamRun packages' entries out, which their archives lock anew, and names nothing when no pin moved", async () => {
    assert.equal(await lockfiles.releaseAsync({ ...lockedPackages, [OWN_LOCATION]: ownEntry({ a: "1.0.0" }) }, new Map([["", { dependencies: { a: "1.0.0", [OWN]: "0.0.2" } }]])),
      "named: ; kept: , node_modules/a, node_modules/b");
  });

  it("names no pin the lockfile doesn't hold yet, since npm adds it, and keeps a package whose name only starts with a moved one's", async () => {
    assert.equal(await lockfiles.releaseAsync({ ...lockedPackages, "node_modules/a-other": entry("a-other") }, new Map([["", { dependencies: { a: "1.1.0", c: "1.0.0" } }]])),
      "named: [] a@1.1.0; kept: , node_modules/b, node_modules/a-other");
  });

  it("names a window app pin in the window app's workspace, a development one too, and at the root while its copy is the root's, and skips a manifest that isn't there", async () => {
    assert.equal(await lockfiles.releaseAsync(lockedPackages, new Map([["", { dependencies: { a: "1.0.0" } }], [WINDOW, { devDependencies: { b: "2.0.0" } }]])),
      "named: [src/window] b@2.0.0, [] b@2.0.0; kept: , node_modules/a");
  });

  it("compares a window app pin with the window app's own copy where the app and the window app take different versions", async () => {
    const split = { ...lockedPackages, [WINDOW]: {}, [`${WINDOW}/node_modules/a`]: entry("a", "2.0.0") };
    const app = { dependencies: { a: "1.0.0" } };

    assert.equal(await lockfiles.releaseAsync(split, new Map([["", app], [WINDOW, { dependencies: { a: "2.0.0" } }]])), "named: ; kept: , node_modules/a, node_modules/b, src/window, src/window/node_modules/a");
    assert.equal(await lockfiles.releaseAsync(split, new Map([["", app], [WINDOW, { dependencies: { a: "3.0.0" } }]])), "named: [src/window] a@3.0.0; kept: , node_modules/a, node_modules/b, src/window");
  });

  it("names a window app pin only in the window app's workspace, and keeps the app's copy, where the app pins that package at another version", async () => {
    assert.equal(await lockfiles.releaseAsync(lockedPackages, new Map([["", { dependencies: { a: "1.0.0" } }], [WINDOW, { dependencies: { a: "0.9.0" } }]])),
      "named: [src/window] a@0.9.0; kept: , node_modules/a, node_modules/b");
  });

  it("takes out the app's copy of a moved pin but keeps the window app's own copy", async () => {
    assert.equal(await lockfiles.releaseAsync({ ...lockedPackages, [`${WINDOW}/node_modules/a`]: entry("a", "2.0.0") },
      new Map([["", { dependencies: { a: "1.1.0" } }], [WINDOW, { dependencies: { a: "2.0.0" } }]])),
      "named: [] a@1.1.0; kept: , node_modules/b, src/window/node_modules/a");
  });

  it("names nothing and writes no lockfile when there is none", async () => {
    const app = mkdtempSync(path.join(tmpdir(), "app-lockfile-"));
    folders.push(app);
    const lockfile = path.join(app, "package-lock.json");

    assert.equal((await new AppLockfile(new Set([OWN]), ARCHIVES_START).releaseMovedAsync(lockfile, new Map())).size, 0);
    assert.equal(existsSync(lockfile), false);
  });

  it("takes out of the copy's manifest each pin the app's manifest doesn't hold, one named like an object's own field too, but keeps the TeamRun packages' archives", async () => {
    assert.deepEqual(await lockfiles.restoreAsync(
      { name: "app", dependencies: { a: "1.0.0", b: "^2.0.0", constructor: "^1.0.0", [OWN]: "file:../_packages/noldova-teamrun.core-0.0.1.tgz" }, devDependencies: { c: "1.0.0" } },
      { name: "app", dependencies: { a: "1.0.0", [OWN]: "0.0.1" } }),
    { name: "app", dependencies: { a: "1.0.0", [OWN]: "file:../_packages/noldova-teamrun.core-0.0.1.tgz" }, devDependencies: {} });
  });

  it("writes each workspace's entry with the pins of its own manifest rather than the ranges npm saved", async () => {
    const written = await lockfiles.writeAsync({ "node_modules/a": entry("a"), [WINDOW]: { devDependencies: { b: "^2.0.0" } } },
      new Map([["", { dependencies: { a: "1.0.0" } }], [WINDOW, { devDependencies: { b: "2.0.0" } }]]));

    assert.deepEqual([written[""], written[WINDOW]], [{ dependencies: { a: "1.0.0" } }, { devDependencies: { b: "2.0.0" } }]);
  });
});
