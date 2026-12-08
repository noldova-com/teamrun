/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import "@noldova/context.core";

import { JsonFields } from "../totals/json-fields.ts";

export class AppLockfile {
  private static readonly PACKAGES_FIELD: string = "packages";
  private static readonly ROOT_ENTRY: string = "";
  private static readonly FOLDER: string = "node_modules/";
  private static readonly MANIFEST_NAME: string = "package.json";
  private static readonly PINNED_SECTIONS: readonly string[] = ["dependencies", "devDependencies"];
  private static readonly DEPENDENCY_SECTIONS: readonly string[] = ["dependencies", "optionalDependencies", "peerDependencies"];
  private static readonly COMPARED_FIELDS: readonly string[] = ["version", "resolved", "integrity"];
  private static readonly CHECKSUM_FIELD: string = "integrity";
  private static readonly NOTE_FIELD: string = "deprecated";
  private static readonly SOURCE_FIELD: string = "resolved";
  private static readonly VERSION_FIELD: string = "version";
  private static readonly VERSION_SEPARATOR: string = "@";
  private static readonly ENCODING: BufferEncoding = "utf8";
  private static readonly INDENT: number = 2;

  private readonly own: ReadonlySet<string>;
  private readonly archivesStart: string;

  public constructor(own: ReadonlySet<string>, archivesStart: string) {
    this.own = own;
    this.archivesStart = archivesStart;
  }

  public async writeAsync(generated: string, manifest: string, file: string): Promise<void> {
    const lockfile = await AppLockfile.readAsync(generated);
    const pins = await AppLockfile.readAsync(manifest);
    const kept: Record<string, unknown> = {};
    for (const [location, entry] of Object.entries(AppLockfile.readRecord(lockfile, AppLockfile.PACKAGES_FIELD)))
      kept[location] = location === AppLockfile.ROOT_ENTRY ? AppLockfile.pin(entry, pins)
        : this.isOwn(location) ? this.locate(AppLockfile.without(entry, [AppLockfile.NOTE_FIELD, AppLockfile.CHECKSUM_FIELD]))
          : AppLockfile.without(entry, [AppLockfile.NOTE_FIELD]);
    await AppLockfile.writeLockfileAsync(file, lockfile, kept);
  }

  public async releaseMovedAsync(file: string, manifests: readonly string[]): Promise<readonly string[]> {
    if (!existsSync(file))
      return [];
    const lockfile = await AppLockfile.readAsync(file);
    const locked = AppLockfile.readRecord(lockfile, AppLockfile.PACKAGES_FIELD);
    const moved = new Map<string, string>();
    for (const manifest of manifests.filter(t => existsSync(t))) {
      const pins = await AppLockfile.readAsync(manifest);
      for (const section of AppLockfile.PINNED_SECTIONS)
        for (const [name, pin] of Object.entries(AppLockfile.readRecord(pins, section)))
          if (!this.own.has(name) && Object.hasOwn(locked, `${AppLockfile.FOLDER}${name}`)
            && AppLockfile.asRecord(locked[`${AppLockfile.FOLDER}${name}`])[AppLockfile.VERSION_FIELD] !== pin)
            moved.set(name, String(pin));
    }
    const kept = Object.fromEntries(Object.entries(locked).filter(([location]) => !location.includes(AppLockfile.FOLDER)
      || !(this.isOwn(location) || moved.has(AppLockfile.nameAt(location)))));
    await AppLockfile.writeLockfileAsync(file, lockfile, kept);
    return [...moved].map(([name, pin]) => `${name}${AppLockfile.VERSION_SEPARATOR}${pin}`);
  }

  public async findUnlockedAsync(file: string, installed: string): Promise<readonly string[]> {
    const locked = AppLockfile.readRecord(await AppLockfile.readAsync(file), AppLockfile.PACKAGES_FIELD);
    const unlocked = Object.entries(AppLockfile.readRecord(await AppLockfile.readAsync(installed), AppLockfile.PACKAGES_FIELD))
      .filter(([location, entry]) => location !== AppLockfile.ROOT_ENTRY && !this.isOwn(location) && !AppLockfile.isLockedAs(locked[location], entry))
      .map(([location]) => location);
    for (const [location, entry] of Object.entries(locked))
      if (this.isOwn(location) ? !await AppLockfile.isDependedOnAsAsync(entry, path.join(path.dirname(file), location, AppLockfile.MANIFEST_NAME)) : this.isArchive(entry))
        unlocked.push(location);
    return [...new Set(unlocked)];
  }

  private isOwn(location: string): boolean {
    return this.own.has(AppLockfile.nameAt(location));
  }

  private static nameAt(location: string): string {
    return location.slice(location.lastIndexOf(AppLockfile.FOLDER) + AppLockfile.FOLDER.length);
  }

  private locate(entry: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> {
    const source = String(entry[AppLockfile.SOURCE_FIELD] ?? "");
    const archive = source.slice(Math.max(source.lastIndexOf("/"), source.lastIndexOf("\\")) + 1);
    return { ...entry, [AppLockfile.SOURCE_FIELD]: `${this.archivesStart}${archive}` };
  }

  private isArchive(entry: unknown): boolean {
    return String(AppLockfile.asRecord(entry)[AppLockfile.SOURCE_FIELD] ?? "").startsWith(this.archivesStart);
  }

  private static isLockedAs(locked: unknown, installed: unknown): boolean {
    const lockedEntry = AppLockfile.asRecord(locked);
    const installedEntry = AppLockfile.asRecord(installed);
    return !Object.isUndefined(locked) && AppLockfile.COMPARED_FIELDS.every(t => lockedEntry[t] === installedEntry[t]);
  }

  private static async isDependedOnAsAsync(locked: unknown, manifest: string): Promise<boolean> {
    if (!existsSync(manifest))
      return false;
    const lockedEntry = AppLockfile.asRecord(locked);
    const installedManifest = await AppLockfile.readAsync(manifest);
    return AppLockfile.DEPENDENCY_SECTIONS.every(t => AppLockfile.isSameRecord(AppLockfile.asRecord(lockedEntry[t]), AppLockfile.asRecord(installedManifest[t])));
  }

  private static isSameRecord(first: Readonly<Record<string, unknown>>, second: Readonly<Record<string, unknown>>): boolean {
    const keys = Object.keys(first);
    return keys.length === Object.keys(second).length && keys.every(t => Object.hasOwn(second, t) && first[t] === second[t]);
  }

  private static pin(entry: unknown, manifest: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> {
    const pinned: Record<string, unknown> = { ...AppLockfile.asRecord(entry) };
    for (const section of AppLockfile.PINNED_SECTIONS)
      if (!Object.isUndefined(manifest[section]))
        pinned[section] = manifest[section];
    return pinned;
  }

  private static without(entry: unknown, fields: readonly string[]): Readonly<Record<string, unknown>> {
    return Object.fromEntries(Object.entries(AppLockfile.asRecord(entry)).filter(([field]) => !fields.includes(field)));
  }

  private static async writeLockfileAsync(file: string, lockfile: Readonly<Record<string, unknown>>, packages: Readonly<Record<string, unknown>>): Promise<void> {
    await writeFile(file, `${JSON.stringify({ ...lockfile, [AppLockfile.PACKAGES_FIELD]: packages }, null, AppLockfile.INDENT)}\n`);
  }

  private static async readAsync(file: string): Promise<Readonly<Record<string, unknown>>> {
    return AppLockfile.asRecord(JSON.parse(await readFile(file, AppLockfile.ENCODING)));
  }

  private static readRecord(value: Readonly<Record<string, unknown>>, field: string): Readonly<Record<string, unknown>> {
    return AppLockfile.asRecord(value[field]);
  }

  private static asRecord(value: unknown): Readonly<Record<string, unknown>> {
    return JsonFields.record(value);
  }
}
