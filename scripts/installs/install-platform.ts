/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";

export class InstallPlatform {
  private static readonly ANY: string = "any";
  private static readonly NOT: string = "!";
  private static readonly LINUX: string = "linux";
  private static readonly GLIBC: string = "glibc";
  private static readonly MUSL: string = "musl";
  private static readonly LOADER_SCRIPT: string = "/usr/bin/ldd";

  public readonly system: string;
  public readonly processor: string;
  public readonly library: string;

  public constructor(system: string, processor: string, library: string = "") {
    this.system = system;
    this.processor = processor;
    this.library = library;
  }

  public static current(): InstallPlatform {
    return new InstallPlatform(process.platform, process.arch, process.platform === InstallPlatform.LINUX ? InstallPlatform.readLibrary() : "");
  }

  public fits(systems: unknown, processors: unknown, libraries: unknown): boolean {
    return InstallPlatform.allows(systems, this.system) && InstallPlatform.allows(processors, this.processor) && InstallPlatform.allows(libraries, this.library);
  }

  private static allows(named: unknown, value: string): boolean {
    if (named === undefined)
      return true;
    const names = (Array.isArray(named) ? named : [named]).map(t => String(t));
    if (names.length === 1 && names[0] === InstallPlatform.ANY)
      return true;
    const refused = names.filter(t => t.startsWith(InstallPlatform.NOT));
    return value.length > 0 && !refused.includes(`${InstallPlatform.NOT}${value}`) && (names.includes(value) || refused.length === names.length);
  }

  private static readLibrary(): string {
    try {
      return readFileSync(InstallPlatform.LOADER_SCRIPT, "utf8").includes(InstallPlatform.MUSL) ? InstallPlatform.MUSL : InstallPlatform.GLIBC;
    }
    catch {
      return InstallPlatform.GLIBC;
    }
  }
}
