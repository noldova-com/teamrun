/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";

import { LocalEndpoint } from "../../models/local-endpoint.js";
import { ProcessCommand } from "../../models/process-command.js";
import { GgufHeader } from "./gguf-header.js";
import { LocalModel } from "./local-model.js";
import { LocalModelFacts } from "./local-model-facts.js";
import { LocalResources } from "./local-resources.js";

export class LocalSources {
  public readonly folder: string;
  public readonly platform: string;
  public readonly environment: NodeJS.ProcessEnv;
  public readonly startTimeout: number;
  private readonly command: ProcessCommand | null;

  public constructor(environment: NodeJS.ProcessEnv, platform: string, command: ProcessCommand | null, startTimeout: number) {
    this.environment = environment;
    this.platform = platform;
    this.command = command;
    this.startTimeout = startTimeout;
    const named = environment[LocalResources.folderVariable];
    this.folder = Object.isUndefined(named) || named.trim().length === 0 ? join(homedir(), ...LocalResources.folderSegments) : named;
  }

  public get serverFile(): string {
    const named = this.environment[LocalResources.serverFolderVariable];
    const folder = Object.isUndefined(named) || named.trim().length === 0 ? join(this.folder, LocalResources.serverFolderName) : named;
    return join(folder, this.platform === LocalResources.windowsPlatform ? LocalResources.serverFileWindows : LocalResources.serverFilePosix);
  }

  public get serverCommand(): ProcessCommand {
    return Object.isNull(this.command) ? new ProcessCommand(this.serverFile, []) : this.command;
  }

  public get pidFile(): string {
    return join(this.folder, LocalResources.serverFolderName, LocalResources.pidFileName);
  }

  public async listAsync(address: string | null, signal: AbortSignal): Promise<readonly LocalModel[]> {
    return Object.isNull(address) ? this.listManaged() : await LocalSources.listServerAsync(new LocalEndpoint(address, null), signal);
  }

  public listManaged(): readonly LocalModel[] {
    const folder = join(this.folder, LocalResources.modelsFolderName);
    if (!existsSync(folder))
      return [];
    const all = readdirSync(folder).filter(t => t.toLowerCase().endsWith(LocalResources.modelExtension)).sort();
    const files = all.filter(t => !LocalResources.helperFilePattern.test(t));
    const projectors = all.filter(t => LocalResources.projectorFilePattern.test(t));
    return files.filter(t => LocalSources.isFirstPart(t)).map(file => {
      const base = file.replace(LocalResources.partPattern, String.empty).replace(LocalResources.modelExtensionPattern, String.empty);
      const bytes = files.filter(t => t === file || (LocalResources.partPattern.test(t) && t.replace(LocalResources.partPattern, String.empty) === base))
        .reduce((total, t) => total + statSync(join(folder, t)).size, 0);
      const projector = LocalSources.projectorOf(base, projectors);
      const description = LocalResources.formatManagedDescription(LocalSources.sizeOf(bytes));
      return new LocalModel(LocalResources.managedModelPrefix + base, LocalSources.nameOf(base), description, null, base, join(folder, file),
        Object.isNull(projector) ? null : join(folder, projector),
        new LocalModelFacts(GgufHeader.contextLengthOf(join(folder, file)), !Object.isNull(projector)));
    });
  }

  public async findAsync(address: string | null, requested: string | null, signal: AbortSignal): Promise<LocalModel> {
    if (Object.isNull(address)) {
      const managed = this.listManaged();
      const model = Object.isNull(requested) ? managed.at(0) : managed.find(t => t.id === requested);
      if (Object.isUndefined(model))
        throw new Error(Object.isNull(requested) ? LocalResources.noModels : LocalResources.formatModelMissing(requested));
      return model;
    }
    const endpoint = new LocalEndpoint(address, null);
    const ids = await LocalSources.listIdsAsync(endpoint, signal);
    const id = Object.isNull(requested) ? ids.at(0) : ids.find(t => t === requested);
    if (Object.isUndefined(id))
      throw new Error(Object.isNull(requested) ? LocalResources.noModels : LocalResources.formatModelMissing(requested));
    return await LocalSources.serverModelAsync(endpoint, id, signal);
  }

  public static async listServerAsync(endpoint: LocalEndpoint, signal: AbortSignal): Promise<readonly LocalModel[]> {
    const ids = (await LocalSources.listIdsAsync(endpoint, signal)).slice(0, LocalResources.maxServerModels);
    const models: LocalModel[] = [];
    for (let start = 0; start < ids.length; start += LocalResources.probeBatch) {
      const batch = ids.slice(start, start + LocalResources.probeBatch);
      models.push(...await Promise.all(batch.map(t => LocalSources.serverModelAsync(endpoint, t, signal))));
    }
    return models;
  }

  public static async listIdsAsync(endpoint: LocalEndpoint, signal: AbortSignal): Promise<readonly string[]> {
    const timed = AbortSignal.any([signal, AbortSignal.timeout(LocalResources.probeTimeout)]);
    const response = await fetch(`${endpoint.address}${LocalResources.modelsPath}`, { headers: endpoint.headers, signal: timed, redirect: LocalResources.noRedirects })
      .catch(LocalSources.unanswered);
    if (!Object.isNull(response) && LocalResources.keyRefusedStatuses.includes(response.status))
      throw new Error(Object.isNull(endpoint.key) ? LocalResources.formatServerWantsKey(endpoint.address)
        : LocalResources.formatServerRefusedKey(endpoint.address));
    if (Object.isNull(response) || !response.ok) {
      signal.throwIfAborted();
      throw new Error(LocalResources.formatServerDown(endpoint.address));
    }
    return JsonReader.fromValue(await response.json()).readObjectArray(LocalResources.dataField).map(t => t.readNonBlankString(LocalResources.idField));
  }

  private static async serverModelAsync(endpoint: LocalEndpoint, id: string, signal: AbortSignal): Promise<LocalModel> {
    const facts = await LocalModelFacts.readAsync(endpoint, id, signal);
    return new LocalModel(id, id, LocalResources.formatServerDescription(endpoint.address), endpoint.address, id, String.empty, null, facts);
  }

  private static unanswered(): null {
    return null;
  }

  private static isFirstPart(file: string): boolean {
    const part = LocalResources.partPattern.exec(file);
    return Object.isNull(part) || part[1] === LocalResources.firstPart;
  }

  private static projectorOf(base: string, projectors: readonly string[]): string | null {
    const lower = base.toLowerCase();
    const named = projectors.filter(t => {
      const stem = LocalSources.stemOf(t).toLowerCase();
      return lower.startsWith(`${stem}-`) || lower === stem;
    }).sort((a, b) => LocalSources.stemOf(b).length - LocalSources.stemOf(a).length);
    const [longest] = named;
    return Object.isUndefined(longest) ? null : longest;
  }

  private static stemOf(projector: string): string {
    return projector.replace(LocalResources.projectorFilePattern, String.empty).replace(LocalResources.modelExtensionPattern, String.empty)
      .replace(LocalResources.quantSuffix, String.empty);
  }

  private static nameOf(base: string): string {
    return base.replace(LocalResources.nameSeparatorPattern, " ");
  }

  private static sizeOf(bytes: number): string {
    return `${(bytes / 1e9).toFixed(1)} GB`;
  }
}
