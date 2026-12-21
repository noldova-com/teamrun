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

  private readonly layout: BuildLayout;
  private readonly archives: ArchiveReader = new ArchiveReader();

  public constructor(layout: BuildLayout) {
    this.layout = layout;
  }

  public async installAsync(manifest: PackageManifest, archive: string): Promise<void> {
    const files = await this.archives.readAsync(archive);
    const packed = files.get(`${PackageInstaller.ARCHIVE_PREFIX}${PackageInstaller.MANIFEST_FILE}`);
    if (Object.isUndefined(packed))
      throw new PackageException(`${archive} holds no ${PackageInstaller.MANIFEST_FILE}.`);
    const unmet = await this.findUnmetAsync(JSON.parse(packed.toString("utf8")));
    if (unmet.length > 0)
      throw new PackageException(`Installing ${manifest.name} failed, since the root's node_modules doesn't hold what it asks for:\n${unmet.join("\n")}`);
    const folder = this.layout.locateInstalled(manifest.name);
    await rm(folder, { recursive: true, force: true });
    for (const [entry, content] of files) {
      const file = path.join(folder, ...entry.slice(PackageInstaller.ARCHIVE_PREFIX.length).split("/"));
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, content);
    }
  }

  public async removeOthersAsync(packages: readonly PackageManifest[]): Promise<void> {
    for (const name of await this.listInstalledAsync())
      if (PackageNaming.isOwn(name) && packages.every(t => t.name !== name))
        await rm(this.layout.locateInstalled(name), { recursive: true, force: true });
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

  private async findUnmetAsync(packed: unknown): Promise<readonly string[]> {
    const meta = JsonFields.read(packed, PackageInstaller.PEER_META_SECTION);
    const unmet: string[] = [];
    for (const section of PackageInstaller.SECTIONS)
      for (const [name, asked] of Object.entries(JsonFields.record(JsonFields.read(packed, section)))) {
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

  private static isMet(asked: string, version: string): boolean {
    return VersionRange.parse(asked)?.includes(version) ?? asked === version;
  }
}
