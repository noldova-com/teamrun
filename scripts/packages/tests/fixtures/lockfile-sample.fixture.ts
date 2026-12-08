/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { JsonFields } from "../../../totals/json-fields.ts";
import { AppLockfile } from "../../app-lockfile.ts";

export class LockfileSample {
  private static readonly PREFIX: string = "app-lockfile-";
  private static readonly LOCKFILE_NAME: string = "package-lock.json";
  private static readonly MANIFEST_NAME: string = "package.json";
  private static readonly ORIGINAL_NAME: string = "original.json";
  private static readonly WRITTEN_NAME: string = "written.json";
  private static readonly MISSING_WORKSPACE: string = "missing";
  private static readonly ROOT_ENTRY: string = "";
  private static readonly PACKAGES_FIELD: string = "packages";
  private static readonly ENCODING: BufferEncoding = "utf8";
  private readonly folders: string[] = [];
  private readonly lockfile: AppLockfile;

  public constructor(lockfile: AppLockfile) {
    this.lockfile = lockfile;
  }

  public async releaseAsync(locked: Readonly<Record<string, unknown>>, manifests: ReadonlyMap<string, Readonly<Record<string, unknown>>>): Promise<string> {
    const app = this.create(locked);
    const file = path.join(app, LockfileSample.LOCKFILE_NAME);
    const named = await this.lockfile.releaseMovedAsync(file, LockfileSample.writeManifests(app, manifests));
    const pins = [...named].map(([workspace, names]) => `[${workspace}] ${names.join(" ")}`);

    return `named: ${pins.join(", ")}; kept: ${Object.keys(LockfileSample.readPackages(file)).join(", ")}`;
  }

  public async writeAsync(generated: Readonly<Record<string, unknown>>, manifests: ReadonlyMap<string, Readonly<Record<string, unknown>>>): Promise<Readonly<Record<string, unknown>>> {
    const app = this.create(generated);
    const file = path.join(app, LockfileSample.WRITTEN_NAME);
    await this.lockfile.writeAsync(path.join(app, LockfileSample.LOCKFILE_NAME), LockfileSample.writeManifests(app, manifests), file);

    return LockfileSample.readPackages(file);
  }

  public async restoreAsync(saved: Readonly<Record<string, unknown>>, original: Readonly<Record<string, unknown>>): Promise<Readonly<Record<string, unknown>>> {
    const app = this.create({});
    const copy = path.join(app, LockfileSample.MANIFEST_NAME);
    const pins = path.join(app, LockfileSample.ORIGINAL_NAME);
    LockfileSample.write(copy, saved);
    LockfileSample.write(pins, original);
    await this.lockfile.restorePinsAsync(copy, pins);

    return JsonFields.record(JSON.parse(readFileSync(copy, LockfileSample.ENCODING)));
  }

  public remove(): void {
    for (const folder of this.folders.splice(0))
      rmSync(folder, { recursive: true, force: true });
  }

  private create(locked: Readonly<Record<string, unknown>>): string {
    const app = mkdtempSync(path.join(tmpdir(), LockfileSample.PREFIX));
    this.folders.push(app);
    LockfileSample.write(path.join(app, LockfileSample.LOCKFILE_NAME), { lockfileVersion: 3, [LockfileSample.PACKAGES_FIELD]: { [LockfileSample.ROOT_ENTRY]: {}, ...locked } });

    return app;
  }

  private static writeManifests(app: string, manifests: ReadonlyMap<string, Readonly<Record<string, unknown>>>): ReadonlyMap<string, string> {
    const files = new Map<string, string>();
    for (const [workspace, manifest] of manifests) {
      const file = path.join(app, workspace, LockfileSample.MANIFEST_NAME);
      LockfileSample.write(file, manifest);
      files.set(workspace, file);
    }
    files.set(LockfileSample.MISSING_WORKSPACE, path.join(app, LockfileSample.MISSING_WORKSPACE, LockfileSample.MANIFEST_NAME));

    return files;
  }

  private static readPackages(file: string): Readonly<Record<string, unknown>> {
    return JsonFields.record(JsonFields.record(JSON.parse(readFileSync(file, LockfileSample.ENCODING)))[LockfileSample.PACKAGES_FIELD]);
  }

  private static write(file: string, value: unknown): void {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(value));
  }
}
