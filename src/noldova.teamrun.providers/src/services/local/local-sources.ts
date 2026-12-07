/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { appendFileSync, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import "@noldova/context.core";
import { LocalResources } from "./local-resources.js";

export interface LocalModel {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly source: string;
  readonly address: string | null;
  readonly remoteId: string;
  readonly file: string | null;
  readonly keyVariable: string | null;
}

interface UserRunSource {
  readonly name: string;
  readonly address: string;
  readonly keyVariable: string | null;
}

export class LocalSources {
  public readonly folder: string;
  private readonly environment: NodeJS.ProcessEnv;

  public constructor(environment: NodeJS.ProcessEnv) {
    this.environment = environment;
    const named = environment[LocalResources.folderVariable];
    this.folder = Object.isUndefined(named) || named.trim().length === 0 ? join(homedir(), ...LocalResources.folderSegments) : named;
  }

  public get serverFile(): string {
    const named = this.environment[LocalResources.serverFolderVariable];
    const folder = Object.isUndefined(named) || named.trim().length === 0 ? join(this.folder, LocalResources.serverFolderName) : named;
    return join(folder, process.platform === "win32" ? LocalResources.serverFileWindows : LocalResources.serverFilePosix);
  }

  public get pidFile(): string {
    return join(this.folder, LocalResources.serverFolderName, LocalResources.pidFileName);
  }

  public noteTimings(entry: object): void {
    try {
      appendFileSync(join(this.folder, LocalResources.serverFolderName, LocalResources.timingsFileName), `${JSON.stringify(entry)}\n`);
    }
    catch {
      return;
    }
  }

  public keyOf(model: LocalModel): string | null {
    if (Object.isNull(model.keyVariable))
      return null;
    const key = this.environment[model.keyVariable];
    return Object.isUndefined(key) || key.length === 0 ? null : key;
  }

  public async listAsync(): Promise<readonly LocalModel[]> {
    const userRun = [...this.readSources(), ...LocalResources.usualSources.map(t => ({ ...t, keyVariable: null }))];
    const seen = new Set<string>();
    const unique = userRun.filter(t => {
      const address = LocalSources.trimAddress(t.address);
      if (seen.has(address))
        return false;
      seen.add(address);
      return true;
    });
    const listed = await Promise.all(unique.map(t => this.listSourceAsync(t)));
    return [...this.listManaged(), ...listed.flat()];
  }

  public listManaged(): readonly LocalModel[] {
    const folder = join(this.folder, LocalResources.modelsFolderName);
    if (!existsSync(folder))
      return [];
    const files = readdirSync(folder).filter(t => t.toLowerCase().endsWith(LocalResources.modelExtension)).sort();
    return files.filter(t => {
      const part = LocalResources.partPattern.exec(t);
      return Object.isNull(part) || part[1] === LocalResources.firstPart;
    }).map(file => {
      const base = file.replace(LocalResources.partPattern, "").replace(/\.gguf$/iu, "");
      const bytes = files.filter(t => t === file || (LocalResources.partPattern.test(t) && t.replace(LocalResources.partPattern, "") === base))
        .reduce((total, t) => total + statSync(join(folder, t)).size, 0);
      return {
        id: [LocalResources.managedSource, base].join(LocalResources.modelSeparator),
        name: LocalSources.nameOf(base),
        description: LocalResources.formatManagedDescription(LocalSources.sizeOf(bytes)),
        source: LocalResources.managedSourceName,
        address: null,
        remoteId: base,
        file: join(folder, file),
        keyVariable: null
      };
    });
  }

  private readSources(): readonly UserRunSource[] {
    const file = join(this.folder, LocalResources.sourcesFileName);
    if (!existsSync(file))
      return [];
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    if (!Array.isArray(parsed))
      return [];
    const sources: UserRunSource[] = [];
    for (const entry of parsed) {
      if (Object.isNullOrUndefined(entry) || typeof entry !== "object")
        continue;
      const name: unknown = Reflect.get(entry, "name");
      const address: unknown = Reflect.get(entry, "address");
      const keyVariable: unknown = Reflect.get(entry, "keyVariable");
      if (Object.isString(name) && Object.isString(address))
        sources.push({ name, address, keyVariable: Object.isString(keyVariable) ? keyVariable : null });
    }
    return sources;
  }

  private async listSourceAsync(source: UserRunSource): Promise<readonly LocalModel[]> {
    const address = LocalSources.trimAddress(source.address);
    const key = Object.isNull(source.keyVariable) ? undefined : this.environment[source.keyVariable];
    try {
      const response = await fetch(`${address}${LocalResources.modelsPath}`, {
        headers: Object.isUndefined(key) || key.length === 0 ? {} : { authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(LocalResources.probeTimeout)
      });
      if (!response.ok)
        return [];
      const body: unknown = await response.json();
      const data: unknown = Object.isNullOrUndefined(body) || typeof body !== "object" ? null : Reflect.get(body, "data");
      if (!Array.isArray(data))
        return [];
      return data.map((t: unknown) => Object.isNullOrUndefined(t) || typeof t !== "object" ? null : Reflect.get(t, "id"))
        .filter((t): t is string => Object.isString(t) && t.length > 0)
        .map(id => ({
          id: [source.name, id].join(LocalResources.modelSeparator),
          name: id,
          description: LocalResources.formatUserRunDescription(source.name, address),
          source: source.name,
          address,
          remoteId: id,
          file: null,
          keyVariable: source.keyVariable
        }));
    }
    catch {
      return [];
    }
  }

  private static trimAddress(address: string): string {
    return address.trim().replace(/\/+$/u, "").replace(/\/v1$/u, "");
  }

  private static nameOf(base: string): string {
    return base.replace(/[-_]/gu, " ");
  }

  private static sizeOf(bytes: number): string {
    return `${(bytes / 1e9).toFixed(1)} GB`;
  }
}
