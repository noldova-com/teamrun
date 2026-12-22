/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { InstallPlatform } from "./install-platform.ts";
import { LeftOutPackage } from "./left-out-package.ts";

export class OptionalPackages {
  private static readonly LOCKFILE_NAME: string = "package-lock.json";
  private static readonly MANIFEST_NAME: string = "package.json";
  private static readonly FOLDER: string = "node_modules";
  private static readonly DEPENDENCY_SECTIONS: readonly string[] = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];

  private readonly root: string;
  private readonly platform: InstallPlatform;

  public constructor(root: string, platform: InstallPlatform) {
    this.root = root;
    this.platform = platform;
  }

  public findLeftOut(): readonly LeftOutPackage[] {
    const locked = OptionalPackages.readFields(OptionalPackages.readFields(JSON.parse(readFileSync(path.join(this.root, OptionalPackages.LOCKFILE_NAME), "utf8"))).get("packages"));
    return [...this.listInstallable(locked)]
      .filter(t => OptionalPackages.readFields(locked.get(t)).get("optional") === true && !existsSync(path.join(this.root, t, OptionalPackages.MANIFEST_NAME)))
      .sort()
      .map(t => {
        const entry = OptionalPackages.readFields(locked.get(t));
        return new LeftOutPackage(t, String(entry.get("version")), String(entry.get("resolved")));
      });
  }

  private listInstallable(locked: ReadonlyMap<string, unknown>): ReadonlySet<string> {
    const reached = new Set([...locked.keys()].filter(t => !t.split("/").includes(OptionalPackages.FOLDER)));
    for (const location of reached) {
      const entry = OptionalPackages.readFields(locked.get(location));
      for (const name of OptionalPackages.DEPENDENCY_SECTIONS.flatMap(t => [...OptionalPackages.readFields(entry.get(t)).keys()])) {
        const found = OptionalPackages.locate(locked, location, name);
        if (found !== null && this.fits(OptionalPackages.readFields(locked.get(found))))
          reached.add(found);
      }
    }
    return reached;
  }

  private fits(entry: ReadonlyMap<string, unknown>): boolean {
    return this.platform.fits(entry.get("os"), entry.get("cpu"), entry.get("libc"));
  }

  private static locate(locked: ReadonlyMap<string, unknown>, from: string, name: string): string | null {
    const parts = from.length === 0 ? [] : from.split("/");
    for (let count = parts.length; count >= 0; count--) {
      const candidate = [...parts.slice(0, count), OptionalPackages.FOLDER, name].join("/");
      if (locked.has(candidate))
        return candidate;
    }
    return null;
  }

  private static readFields(value: unknown): ReadonlyMap<string, unknown> {
    return new Map<string, unknown>(typeof value === "object" && value !== null ? Object.entries(value) : []);
  }
}
