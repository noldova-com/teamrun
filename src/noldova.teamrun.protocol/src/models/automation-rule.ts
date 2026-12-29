/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";
import { AutomationTime } from "./automation-time.js";
import { AutomationWatch } from "./automation-watch.js";

export class AutomationRule {
  public readonly name: string;
  public readonly teammateId: string;
  public readonly projectId: string | null;
  public readonly chatId: string | null;
  public readonly text: string;
  public readonly mode: string | null;
  public readonly time: AutomationTime | null;
  public readonly watch: AutomationWatch | null;

  public constructor(name: string, teammateId: string, projectId: string | null, chatId: string | null, text: string, mode: string | null,
    time: AutomationTime | null, watch: AutomationWatch | null) {
    if (name.trim().length === 0 || !Resources.automationNamePattern.test(name))
      throw new ArgumentException(Resources.automationNameInvalid, Resources.nameField);
    ArgumentException.throwIfNullOrWhitespace(teammateId, Resources.teammateIdField);
    if (!Object.isNull(projectId))
      ArgumentException.throwIfNullOrWhitespace(projectId, Resources.projectIdField);
    if (!Object.isNull(chatId))
      ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    if (!Object.isNull(projectId) && !Object.isNull(chatId))
      throw new ArgumentException(Resources.automationOnePlace, Resources.projectIdField);
    ArgumentException.throwIfNullOrWhitespace(text, Resources.textField);
    if (text.length > Resources.maximumAutomationTextLength)
      throw new ArgumentException(Resources.automationTextTooLong, Resources.textField);
    if (!Object.isNull(mode))
      ArgumentException.throwIfNullOrWhitespace(mode, Resources.modeField);
    if (Object.isNull(time) === Object.isNull(watch))
      throw new ArgumentException(Resources.automationOneTrigger, Resources.timeRuleField);

    this.name = name;
    this.teammateId = teammateId;
    this.projectId = projectId;
    this.chatId = chatId;
    this.text = text;
    this.mode = mode;
    this.time = time;
    this.watch = watch;
  }

  public static fromReader(reader: JsonReader): AutomationRule {
    const time = reader.readNullableObject(Resources.timeRuleField);
    const watch = reader.readNullableObject(Resources.watchField);
    return new AutomationRule(reader.readNonBlankString(Resources.nameField), reader.readNonBlankString(Resources.teammateIdField),
      reader.readNullableString(Resources.projectIdField), reader.readNullableString(Resources.chatIdField), reader.readNonBlankString(Resources.textField),
      reader.readNullableString(Resources.modeField), Object.isNull(time) ? null : AutomationTime.fromReader(time),
      Object.isNull(watch) ? null : AutomationWatch.fromReader(watch));
  }

  public toJson(): JsonObject {
    return {
      [Resources.nameField]: this.name,
      [Resources.teammateIdField]: this.teammateId,
      [Resources.projectIdField]: this.projectId,
      [Resources.chatIdField]: this.chatId,
      [Resources.textField]: this.text,
      [Resources.modeField]: this.mode,
      [Resources.timeRuleField]: this.time?.toJson() ?? null,
      [Resources.watchField]: this.watch?.toJson() ?? null
    };
  }
}
