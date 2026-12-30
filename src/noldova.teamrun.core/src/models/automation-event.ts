/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonObject, JsonReader } from "@noldova/context.json";
import { AutomationEventKind } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class AutomationEvent {
  public readonly key: string;
  public readonly kind: AutomationEventKind;
  public readonly repository: string;
  public readonly number: number;
  public readonly isPullRequest: boolean;

  public constructor(key: string, kind: AutomationEventKind, repository: string, number: number, isPullRequest: boolean) {
    ArgumentException.throwIfNullOrWhitespace(key, Resources.keyField);
    if (!Number.isSafeInteger(number) || number <= 0)
      throw new ArgumentException(Resources.automationNumberInvalid, Resources.numberField);

    this.key = key;
    this.kind = kind;
    this.repository = repository;
    this.number = number;
    this.isPullRequest = isPullRequest;
  }

  public static fromReader(reader: JsonReader): AutomationEvent {
    return new AutomationEvent(reader.readNonBlankString(Resources.keyField), reader.readOneOf(Resources.kindField, Object.values(AutomationEventKind)),
      reader.readNonBlankString(Resources.repositoryField), reader.readInteger(Resources.numberField), reader.readBoolean(Resources.isPullRequestField));
  }

  public get url(): string {
    return Resources.formatAutomationItemUrl(this.repository, this.number, this.isPullRequest);
  }

  public toJson(): JsonObject {
    return {
      [Resources.keyField]: this.key,
      [Resources.kindField]: this.kind,
      [Resources.repositoryField]: this.repository,
      [Resources.numberField]: this.number,
      [Resources.isPullRequestField]: this.isPullRequest
    };
  }
}
