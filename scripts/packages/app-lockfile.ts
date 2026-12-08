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
  private static readonly PATH_SEPARATOR: string = "/";
  private static readonly ENCODING: BufferEncoding = "utf8";
  private static readonly INDENT: number = 2;

  private readonly own: ReadonlySet<string>;
  private readonly archivesStart: string;

  public constructor(own: ReadonlySet<string>, archivesStart: string) {
    this.own = own;
    this.archivesStart = archivesStart;
  }

  public async writeAsync(generated: string, manifests: ReadonlyMap<string, string>, file: string): Promise<void> {
    const lockfile = await AppLockfile.readAsync(generated);
    const pins = new Map<string, Readonly<Record<string, unknown>>>();
    for (const [workspace, manifest] of manifests)
      if (existsSync(manifest))
        pins.set(workspace, await AppLockfile.readAsync(manifest));
    const kept: Record<string, unknown> = {};
    for (const [location, entry] of Object.entries(AppLockfile.readRecord(lockfile, AppLockfile.PACKAGES_FIELD))) {
      const manifest = pins.get(location);
      kept[location] = !Object.isUndefined(manifest) ? AppLockfile.pin(entry, manifest)
        : this.isOwn(location) ? this.locate(AppLockfile.without(entry, [AppLockfile.NOTE_FIELD, AppLockfile.CHECKSUM_FIELD]))
          : AppLockfile.without(entry, [AppLockfile.NOTE_FIELD]);
    }
    await AppLockfile.writeLockfileAsync(file, lockfile, kept);
  }

  public async releaseMovedAsync(file: string, manifests: ReadonlyMap<string, string>): Promise<ReadonlyMap<string, readonly string[]>> {
    const named = new Map<string, string[]>();
    if (!existsSync(file))
      return named;

    const lockfile = await AppLockfile.readAsync(file);
    const locked = AppLockfile.readRecord(lockfile, AppLockfile.PACKAGES_FIELD);
    const workspaces = [...manifests.keys()].filter(t => t !== AppLockfile.ROOT_ENTRY);
    const released = new Set<string>();
    const app = manifests.get(AppLockfile.ROOT_ENTRY);
    const appPins = Object.isUndefined(app) || !existsSync(app) ? {} : await AppLockfile.readAsync(app);
    const appNames = new Set(AppLockfile.PINNED_SECTIONS.flatMap(t => Object.keys(AppLockfile.readRecord(appPins, t))));
    for (const [workspace, manifest] of manifests) {
      if (!existsSync(manifest))
        continue;
      const pins = await AppLockfile.readAsync(manifest);
      for (const section of AppLockfile.PINNED_SECTIONS)
        for (const [name, pin] of Object.entries(AppLockfile.readRecord(pins, section))) {
          const copy = AppLockfile.resolve(locked, workspace, name);
          if (this.own.has(name) || Object.isUndefined(copy) || AppLockfile.asRecord(locked[copy])[AppLockfile.VERSION_FIELD] === pin)
            continue;
          const owner = AppLockfile.ownerOf(copy, workspaces);
          const spec = `${name}${AppLockfile.VERSION_SEPARATOR}${String(pin)}`;
          const isAppCopy = workspace !== AppLockfile.ROOT_ENTRY && owner === AppLockfile.ROOT_ENTRY;
          named.set(workspace, [...named.get(workspace) ?? [], spec]);
          if (isAppCopy && appNames.has(name))
            continue;
          if (isAppCopy)
            named.set(AppLockfile.ROOT_ENTRY, [...named.get(AppLockfile.ROOT_ENTRY) ?? [], spec]);
          released.add(AppLockfile.locateCopy(owner, name));
        }
    }
    const kept = Object.fromEntries(Object.entries(locked).filter(([location]) => !location.includes(AppLockfile.FOLDER)
      || !(this.isOwn(location) || released.has(AppLockfile.locateCopy(AppLockfile.ownerOf(location, workspaces), AppLockfile.nameAt(location))))));
    await AppLockfile.writeLockfileAsync(file, lockfile, kept);

    return named;
  }

  public async restorePinsAsync(copy: string, original: string): Promise<void> {
    const saved = await AppLockfile.readAsync(copy);
    const pins = await AppLockfile.readAsync(original);
    const restored: Record<string, unknown> = { ...saved };
    for (const section of AppLockfile.PINNED_SECTIONS)
      if (!Object.isUndefined(saved[section])) {
        const kept = AppLockfile.readRecord(pins, section);
        restored[section] = Object.fromEntries(Object.entries(AppLockfile.readRecord(saved, section)).filter(([name]) => this.own.has(name) || Object.hasOwn(kept, name)));
      }
    await writeFile(copy, `${JSON.stringify(restored, null, AppLockfile.INDENT)}\n`);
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

  private static resolve(locked: Readonly<Record<string, unknown>>, workspace: string, name: string): string | undefined {
    return [AppLockfile.locateCopy(workspace, name), AppLockfile.locateCopy(AppLockfile.ROOT_ENTRY, name)].find(t => Object.hasOwn(locked, t));
  }

  private static ownerOf(location: string, workspaces: readonly string[]): string {
    return workspaces.find(t => location.startsWith(`${t}${AppLockfile.PATH_SEPARATOR}${AppLockfile.FOLDER}`)) ?? AppLockfile.ROOT_ENTRY;
  }

  private static locateCopy(workspace: string, name: string): string {
    return workspace === AppLockfile.ROOT_ENTRY ? `${AppLockfile.FOLDER}${name}` : `${workspace}${AppLockfile.PATH_SEPARATOR}${AppLockfile.FOLDER}${name}`;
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
