/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { OwnMcpServer, OwnMcpServerState, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ConfigurationUnreadableException } from "../exceptions/configuration-unreadable.exception.js";
import { Resources } from "../resources.js";
import { ConfigurationText } from "./configuration-text.js";

export class OwnMcpServersFile {
  public static async listInAsync(file: string, refusal: (reader: JsonReader) => string | null = () => null): Promise<readonly OwnMcpServer[]> {
    const text = await ConfigurationText.readAsync(file, t => Resources.formatOwnMcpConfigUnreadable(t), t => Resources.formatOwnMcpConfigTooLarge(t));
    return OwnMcpServersFile.namesIn(file, text, refusal).filter(t => t !== ProtocolResources.mcpServerName).map(t => new OwnMcpServer(t, OwnMcpServerState.Configured));
  }

  public static async listInProjectsAsync(folders: readonly string[], path: readonly string[]): Promise<readonly OwnMcpServer[]> {
    const files = [...new Set(folders.flatMap(t => OwnMcpServersFile.foldersUp(t)).map(t => join(t, ...path)))];
    return (await Promise.all(files.map(t => OwnMcpServersFile.listInAsync(t)))).flat();
  }

  private static foldersUp(directory: string): readonly string[] {
    const folders: string[] = [];
    let current = resolve(directory);
    for (;;) {
      folders.push(current);
      const parent = dirname(current);
      if (existsSync(join(current, Resources.gitFolderName)) || parent === current)
        return folders;
      current = parent;
    }
  }

  private static namesIn(file: string, text: string | null, refusal: (reader: JsonReader) => string | null): readonly string[] {
    if (Object.isNull(text))
      return [];
    const reader = OwnMcpServersFile.parsed(file, text);
    const refused = refusal(reader);
    if (!Object.isNull(refused))
      throw new ConfigurationUnreadableException(refused);
    try {
      return reader.hasField(Resources.ownMcpServersField) ? Object.keys(reader.readObject(Resources.ownMcpServersField).toJson()) : [];
    }
    catch (error) {
      throw new ConfigurationUnreadableException(Resources.formatOwnMcpConfigUnreadable(file), error);
    }
  }

  private static parsed(file: string, text: string): JsonReader {
    try {
      return JsonReader.parse(text);
    }
    catch (error) {
      throw new ConfigurationUnreadableException(Resources.formatOwnMcpConfigUnreadable(file), error);
    }
  }
}
