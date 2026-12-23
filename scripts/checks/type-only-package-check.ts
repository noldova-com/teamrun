/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Writable } from "node:stream";

import "@noldova/context.core";

import { JsonFields } from "../totals/json-fields.ts";
import type { ICheck } from "./interfaces/i-check.ts";

export class TypeOnlyPackageCheck implements ICheck {
  private static readonly MANIFEST: string = "app/package.json";
  private static readonly LOCKFILE: string = "app/package-lock.json";
  private static readonly SECTION: readonly string[] = ["desktop", "packaging", "typeOnlyPeers"];
  private static readonly PEERS_FIELD: string = "peers";
  private static readonly PACKAGES_FIELD: string = "packages";
  private static readonly PEER_MARK: string = "peer";
  private static readonly DEPENDENCY_SECTIONS: readonly string[] = ["dependencies", "optionalDependencies"];
  private static readonly FOLDER: string = "node_modules/";
  private static readonly APP: string = "the app";

  private readonly root: string;

  public readonly title: string = "Type-only packages";

  public constructor(root: string) {
    this.root = root;
  }

  public async runAsync(output: Writable): Promise<boolean> {
    const manifest = await this.readAsync(TypeOnlyPackageCheck.MANIFEST);
    const section = TypeOnlyPackageCheck.SECTION.reduce<unknown>((value, name) => JsonFields.read(value, name), manifest);
    const names = new Set(Object.values(JsonFields.record(section)).flatMap(t => new JsonFields(t, TypeOnlyPackageCheck.MANIFEST, TypeOnlyPackageCheck.SECTION).texts(TypeOnlyPackageCheck.PEERS_FIELD)));
    const locked = JsonFields.record(JsonFields.read(await this.readAsync(TypeOnlyPackageCheck.LOCKFILE), TypeOnlyPackageCheck.PACKAGES_FIELD));
    const shipped = [...names].filter(name => Object.entries(locked).some(([place, entry]) => place.endsWith(`${TypeOnlyPackageCheck.FOLDER}${name}`)
      && JsonFields.read(entry, TypeOnlyPackageCheck.PEER_MARK) !== true));
    for (const name of shipped)
      output.write(`${TypeOnlyPackageCheck.LOCKFILE}: ${name} is a dependency of ${TypeOnlyPackageCheck.dependentsOf(locked, name)}, so the app ships it, but ${TypeOnlyPackageCheck.MANIFEST} names it `
        + `in ${TypeOnlyPackageCheck.SECTION.join(".")} as a package the app takes only types from; a package that needs its types only names it in its devDependencies.\n`);
    output.write(`Packages the app takes only types from: ${names.size}.\n`);
    return shipped.length === 0;
  }

  private static dependentsOf(locked: Readonly<Record<string, unknown>>, name: string): string {
    return Object.entries(locked).filter(([, entry]) => TypeOnlyPackageCheck.DEPENDENCY_SECTIONS.some(t => Object.hasOwn(JsonFields.record(JsonFields.read(entry, t)), name)))
      .map(([place]) => place.length === 0 ? TypeOnlyPackageCheck.APP : place.slice(place.lastIndexOf(TypeOnlyPackageCheck.FOLDER) + TypeOnlyPackageCheck.FOLDER.length)).join(", ");
  }

  private async readAsync(file: string): Promise<unknown> {
    const value: unknown = JSON.parse(await readFile(path.join(this.root, file), "utf8"));
    return value;
  }
}
