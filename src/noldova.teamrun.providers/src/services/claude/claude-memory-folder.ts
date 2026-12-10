/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { realpathSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { isAbsolute, join, resolve } from "node:path";

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import type { TurnMemory } from "@noldova/teamrun.core";

import { ConfigurationUnreadableException } from "../../exceptions/configuration-unreadable.exception.js";
import { Resources } from "../../resources.js";
import { ConfigurationText } from "../configuration-text.js";
import { ClaudeMcpServers } from "./claude-mcp-servers.js";
import { ClaudeMemoryMerge } from "./claude-memory-merge.js";

export class ClaudeMemoryFolder {
  private static readonly copyIns: Map<string, Promise<void>> = new Map<string, Promise<void>>();

  public static nameOf(root: string): string {
    const name = root.replace(Resources.claudeProjectNameCharacters, Resources.claudeProjectNameReplacement);
    return name.length <= Resources.claudeProjectNameLimit ? name
      : `${name.slice(0, Resources.claudeProjectNameLimit)}${Resources.claudeProjectNameReplacement}${ClaudeMemoryFolder.hashOf(root)}`;
  }

  public static async placeAsync(memory: TurnMemory, workingDirectory: string, usualFolder: string, home: string): Promise<string> {
    const name = ClaudeMemoryFolder.nameOf(realpathSync(ClaudeMcpServers.projectRootOf(workingDirectory)));
    const own = ClaudeMemoryFolder.folderOf(memory.ownFolder, name);
    const usual = ClaudeMemoryFolder.folderOf(usualFolder, name);
    const target = memory.followsTeammate ? own : await ClaudeMemoryFolder.personsFolderAsync(usualFolder, home) ?? usual;
    const record = join(memory.ownFolder, Resources.claudeMemoryRecordsFolder, name);
    await ClaudeMemoryFolder.oneAtATimeAsync(target, async () => {
      if (await ClaudeMemoryFolder.lastOfAsync(record) !== target) {
        const sources = [...new Set([...memory.profileFolders.map(t => ClaudeMemoryFolder.folderOf(t, name)), usual, own])].filter(t => t !== target);
        await ClaudeMemoryMerge.mergeAsync(target, sources);
        await mkdir(join(memory.ownFolder, Resources.claudeMemoryRecordsFolder), { recursive: true });
        await writeFile(record, target, Resources.utf8Encoding);
      }
      await mkdir(target, { recursive: true });
    });
    return target;
  }

  private static async oneAtATimeAsync(place: string, work: () => Promise<void>): Promise<void> {
    const before = ClaudeMemoryFolder.copyIns.get(place) ?? Promise.resolve();
    const run = before.then(work);
    const settled = run.catch(() => undefined);
    ClaudeMemoryFolder.copyIns.set(place, settled);
    try {
      await run;
    }
    finally {
      if (ClaudeMemoryFolder.copyIns.get(place) === settled)
        ClaudeMemoryFolder.copyIns.delete(place);
    }
  }

  private static folderOf(root: string, name: string): string {
    return resolve(root, Resources.claudeProjectsFolder, name, Resources.claudeMemoryFolder);
  }

  private static async personsFolderAsync(usualFolder: string, home: string): Promise<string | null> {
    const file = join(usualFolder, Resources.claudeSettingsFile);
    const text = await ConfigurationText.readAsync(file, t => Resources.formatClaudeSettingsUnreadable(t), t => Resources.formatClaudeSettingsTooLarge(t));
    if (Object.isNull(text))
      return null;
    let named: string | undefined;
    try {
      named = JsonReader.parse(text).readOptionalString(Resources.claudeAutoMemoryDirectoryField);
    }
    catch (error) {
      throw new ConfigurationUnreadableException(Resources.formatClaudeSettingsUnreadable(file), error);
    }
    const expanded = Object.isUndefined(named) ? null
      : named.startsWith(Resources.homePrefix) ? join(home, named.slice(Resources.homePrefix.length)) : named;
    return Object.isNull(expanded) || !isAbsolute(expanded) ? null : resolve(expanded);
  }

  private static async lastOfAsync(record: string): Promise<string | null> {
    try {
      return await readFile(record, Resources.utf8Encoding);
    }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === Resources.missingFileCode)
        return null;
      throw error;
    }
  }

  private static hashOf(text: string): string {
    let hash = 0;
    for (let index = 0; index < text.length; index++)
      hash = (Math.imul(hash, Resources.claudeProjectHashFactor) + text.charCodeAt(index)) | 0;
    return Math.abs(hash).toString(Resources.claudeProjectHashRadix);
  }
}
