/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import "@noldova/context.core";

import { JsonFields } from "../totals/json-fields.ts";
import { ArchiveReader } from "./archive.reader.ts";
import type { BuildLayout } from "./build-layout.ts";
import type { PackageManifest } from "./package-manifest.ts";
import { PackageNaming } from "./package-naming.ts";
import { PackageException } from "./package.exception.ts";
import { VersionRange } from "./version-range.ts";

export class PackageInstaller {
  private static readonly ARCHIVE_PREFIX: string = "package/";
  private static readonly MANIFEST_FILE: string = "package.json";
  private static readonly SECTIONS: readonly string[] = ["dependencies", "peerDependencies"];
  private static readonly PEER_META_SECTION: string = "peerDependenciesMeta";
  private static readonly OPTIONAL_FIELD: string = "optional";
  private static readonly VERSION_FIELD: string = "version";
  private static readonly SCOPE_MARK: string = "@";
  private static readonly SCRIPTS_SECTION: string = "scripts";
  private static readonly UNSUPPORTED_FIELDS: readonly string[] = ["bin", "optionalDependencies", "bundleDependencies", "bundledDependencies"];
  private static readonly UNSUPPORTED_SCRIPTS: readonly string[] = ["preinstall", "install", "postinstall"];
  private static readonly REMOVE_RETRIES: number = 5;

  private readonly layout: BuildLayout;
  private readonly archives: ArchiveReader = new ArchiveReader();

  public constructor(layout: BuildLayout) {
    this.layout = layout;
  }

  public async requireInstallableAsync(manifest: PackageManifest, stamped: string): Promise<void> {
    const fields: unknown = JSON.parse(stamped);
    const unsupported = PackageInstaller.listUnsupported(fields);
    if (unsupported.length > 0)
      throw new PackageException(`${manifest.directory}/${PackageInstaller.MANIFEST_FILE} has ${unsupported.join(", ")}, which the build's own install doesn't handle, though npm does where the app installs the package. `
        + "Teach PackageInstaller to handle it first.");
    const unmet = await this.findUnmetAsync(fields);
    if (unmet.length > 0)
      throw new PackageException(`${manifest.name} can't be built, since the root's node_modules doesn't hold what it asks for:\n${unmet.join("\n")}`);
  }

  public async installAsync(manifest: PackageManifest, archive: string): Promise<void> {
    const files = await this.archives.readAsync(archive);
    const folder = this.layout.locateInstalled(manifest.name);
    await PackageInstaller.removeAsync(folder);
    for (const [entry, content] of files) {
      const file = path.join(folder, ...entry.slice(PackageInstaller.ARCHIVE_PREFIX.length).split("/"));
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, content);
    }
  }

  public async removeOthersAsync(packages: readonly PackageManifest[]): Promise<void> {
    for (const name of await this.listInstalledAsync())
      if (PackageNaming.isOwn(name) && packages.every(t => t.name !== name))
        await PackageInstaller.removeAsync(this.layout.locateInstalled(name));
  }

  private async listInstalledAsync(): Promise<readonly string[]> {
    const names: string[] = [];
    if (!existsSync(this.layout.installedFolder))
      return names;
    for (const scope of await readdir(this.layout.installedFolder, { withFileTypes: true }))
      if (scope.isDirectory() && scope.name.startsWith(PackageInstaller.SCOPE_MARK))
        for (const item of await readdir(path.join(this.layout.installedFolder, scope.name), { withFileTypes: true }))
          if (item.isDirectory())
            names.push(`${scope.name}/${item.name}`);
    return names;
  }

  private async findUnmetAsync(fields: unknown): Promise<readonly string[]> {
    const meta = JsonFields.read(fields, PackageInstaller.PEER_META_SECTION);
    const unmet: string[] = [];
    for (const section of PackageInstaller.SECTIONS)
      for (const [name, asked] of Object.entries(JsonFields.record(JsonFields.read(fields, section)))) {
        const version = await this.readVersionAsync(name);
        const isOptional = JsonFields.read(JsonFields.read(meta, name), PackageInstaller.OPTIONAL_FIELD) === true;
        if (Object.isNull(version) ? !isOptional : !PackageInstaller.isMet(String(asked), version))
          unmet.push(`  ${name} ${String(asked)}, and it holds ${version ?? "none"}`);
      }
    return unmet;
  }

  private async readVersionAsync(name: string): Promise<string | null> {
    const file = path.join(this.layout.locateInstalled(name), PackageInstaller.MANIFEST_FILE);
    return existsSync(file) ? String(JsonFields.read(JSON.parse(await readFile(file, "utf8")), PackageInstaller.VERSION_FIELD)) : null;
  }

  private static async removeAsync(folder: string): Promise<void> {
    await rm(folder, { recursive: true, force: true, maxRetries: PackageInstaller.REMOVE_RETRIES });
  }

  private static listUnsupported(fields: unknown): readonly string[] {
    const scripts = JsonFields.record(JsonFields.read(fields, PackageInstaller.SCRIPTS_SECTION));
    return [
      ...PackageInstaller.UNSUPPORTED_FIELDS.filter(t => !Object.isUndefined(JsonFields.read(fields, t))),
      ...PackageInstaller.UNSUPPORTED_SCRIPTS.filter(t => t in scripts).map(t => `${PackageInstaller.SCRIPTS_SECTION}.${t}`)
    ];
  }

  private static isMet(asked: string, version: string): boolean {
    return VersionRange.parse(asked)?.includes(version) ?? asked === version;
  }
}
