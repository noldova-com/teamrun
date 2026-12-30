/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { type JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";
import { CheckCandidate } from "./check-candidate.js";
import { PrivateFolder } from "./private-folder.js";

export class WorkCheckOptions {
  public readonly messageId: string;
  public readonly refusal: string | null;
  public readonly candidates: readonly CheckCandidate[];
  public readonly commands: readonly string[];
  public readonly commandsKey: string;
  public readonly isTrusted: boolean;
  public readonly goneFolders: readonly PrivateFolder[];

  public constructor(messageId: string, refusal: string | null, candidates: readonly CheckCandidate[], commands: readonly string[],
    commandsKey: string, isTrusted: boolean, goneFolders: readonly PrivateFolder[] = []) {
    ArgumentException.throwIfNullOrWhitespace(messageId, Resources.messageIdField);

    this.messageId = messageId;
    this.refusal = refusal;
    this.candidates = [...candidates];
    this.commands = [...commands];
    this.commandsKey = commandsKey;
    this.isTrusted = isTrusted;
    this.goneFolders = [...goneFolders];
  }

  public static fromJson(value: unknown, path?: string): WorkCheckOptions {
    return WorkCheckOptions.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): WorkCheckOptions {
    return new WorkCheckOptions(reader.readNonBlankString(Resources.messageIdField),
      reader.readNullableString(Resources.refusalField),
      reader.readObjectArray(Resources.candidatesField).map(t => CheckCandidate.fromReader(t)),
      reader.readStringArray(Resources.commandsField),
      reader.readString(Resources.commandsKeyField),
      reader.readBoolean(Resources.isTrustedField),
      reader.readObjectArray(Resources.goneFoldersField).map(t => PrivateFolder.fromReader(t)));
  }

  public toJson(): JsonObject {
    return {
      messageId: this.messageId, refusal: this.refusal, candidates: this.candidates.map(t => t.toJson()), commands: [...this.commands],
      commandsKey: this.commandsKey, isTrusted: this.isTrusted, goneFolders: this.goneFolders.map(t => t.toJson())
    };
  }
}
