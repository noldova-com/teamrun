/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class NpmGlobalPackage {
  public readonly name: string;
  public readonly prefix: string;
  public readonly path: string;
  private readonly manifest: string;

  private constructor(name: string, prefix: string, path: string, manifest: string) {
    this.name = name;
    this.prefix = prefix;
    this.path = path;
    this.manifest = manifest;
  }

  public static find(path: string, name: string, platform: string): NpmGlobalPackage | null {
    const segments = name.split(Resources.acpNpmScopeSeparator);
    if (platform === Resources.windowsPlatform) {
      const prefix = dirname(path);
      const manifest = join(prefix, Resources.acpNpmModulesFolder, ...segments, Resources.acpNpmManifestName);
      return existsSync(manifest) ? new NpmGlobalPackage(name, prefix, path, manifest) : null;
    }
    const real = NpmGlobalPackage.realPathOf(path);
    const folder = [String.empty, ...Resources.npmGlobalModulesSegments, ...segments, String.empty].join(sep);
    const at = Object.isNull(real) ? -1 : real.lastIndexOf(folder);
    if (Object.isNull(real) || at <= 0)
      return null;
    const manifest = join(real.slice(0, at + folder.length), Resources.acpNpmManifestName);
    return existsSync(manifest) ? new NpmGlobalPackage(name, real.slice(0, at), path, manifest) : null;
  }

  public readVersion(): string | null {
    try {
      const version = JsonReader.parse(readFileSync(this.manifest, Resources.utf8Encoding)).readOptionalString(Resources.npmVersionField);
      return Object.isUndefined(version) || !Resources.releaseVersionPattern.test(version) ? null : version;
    }
    catch {
      return null;
    }
  }

  private static realPathOf(path: string): string | null {
    try {
      return realpathSync(path);
    }
    catch {
      return null;
    }
  }
}
