/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { MessageDetail } from "@noldova/teamrun.protocol";

import { ShellDialect } from "../enums/shell-dialect.js";
import { ShellStep } from "../models/shell-step.js";
import { Resources } from "../resources.js";
import { CommandTitleReader } from "./command-title.reader.js";
import { ToolTitleResources } from "./tool-title-resources.js";
import { UsageValues } from "./usage-values.js";

export class ToolTitleReader {
  public static shell(command: string, dialect: ShellDialect | null, input: JsonValue | undefined, label?: JsonValue,
    output: string | null = null): JsonObject {
    const description = ToolTitleReader.field(input, Resources.descriptionField);
    const title = [description, label].find(t => Object.isString(t) && !String.isNullOrWhitespace(t) && !MessageDetail.repeatsCommand(t, command))
      ?? CommandTitleReader.titleOf(command, dialect ?? ShellDialect.Posix);
    return { ...new ShellStep(command, dialect, output).toJson(), ...(Object.isNull(title) ? {} : { title }) };
  }

  public static titleOf(tool: string, input: JsonValue | undefined, locations: readonly string[] = [], fallback?: string): string {
    const path = ToolTitleReader.field(input, Resources.claudeFileToolPathKeys.get(tool) ?? Resources.claudeReadPathField)
      ?? ToolTitleReader.field(input, Resources.pathField);
    const files = locations.length > 0 ? locations : Object.isNull(path) ? [] : [path];
    const name = tool.toLowerCase();
    if (files.length > 0 && ToolTitleResources.reads.includes(name))
      return files.length > 1 ? ToolTitleResources.read(files.length) : Resources.formatReadTitle(files);
    if (files.length > 0 && ToolTitleResources.edits.includes(name))
      return ToolTitleResources.edited(files);
    if (ToolTitleResources.listings.includes(name))
      return Object.isNull(path) ? Resources.listedFolderTitle : Resources.formatListedTitle(path);
    const query = ToolTitleReader.field(input, Resources.queryField) ?? ToolTitleReader.field(input, ToolTitleResources.patternField);
    if (!Object.isNull(query) && ToolTitleResources.searches.includes(name))
      return Resources.formatSearchedTitle(query, files);
    if (!Object.isNull(query) && name === ToolTitleResources.webSearch)
      return ToolTitleResources.searchedWeb(query);
    if (ToolTitleResources.fetches.includes(name)) {
      const address = ToolTitleReader.field(input, Resources.antigravityUrlField);
      const site = Object.isNull(address) ? null : URL.parse(address)?.hostname;
      if (Object.isString(site) && site.length > 0)
        return Resources.formatReadTitle([site]);
    }
    return fallback ?? ToolTitleResources.used(tool);
  }

  private static field(input: JsonValue | undefined, name: string): string | null {
    const value = UsageValues.fieldOf(input, name);
    return Object.isString(value) && !String.isNullOrWhitespace(value) ? value.trim() : null;
  }
}
