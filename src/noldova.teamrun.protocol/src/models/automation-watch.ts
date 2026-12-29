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

import { AutomationEventKind } from "../enums/automation-event-kind.js";
import { Resources } from "../resources.js";

export class AutomationWatch {
  public readonly event: AutomationEventKind;
  public readonly repository: string;
  public readonly isOnlyMine: boolean;

  public constructor(event: AutomationEventKind, repository: string, isOnlyMine: boolean) {
    if (!Resources.automationRepositoryPattern.test(repository))
      throw new ArgumentException(Resources.automationRepositoryInvalid, Resources.repositoryField);

    this.event = event;
    this.repository = repository;
    this.isOnlyMine = isOnlyMine;
  }

  public static fromReader(reader: JsonReader): AutomationWatch {
    return new AutomationWatch(reader.readOneOf(Resources.eventField, Object.values(AutomationEventKind)), reader.readNonBlankString(Resources.repositoryField),
      reader.readBoolean(Resources.isOnlyMineField));
  }

  public toJson(): JsonObject {
    return { [Resources.eventField]: this.event, [Resources.repositoryField]: this.repository, [Resources.isOnlyMineField]: this.isOnlyMine };
  }
}
