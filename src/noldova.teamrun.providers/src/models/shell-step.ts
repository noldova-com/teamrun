/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import type { ShellDialect } from "../enums/shell-dialect.js";
import { Resources } from "../resources.js";
import { CommandTitleReader } from "../services/command-title.reader.js";

export class ShellStep {
  public readonly command: string;
  public readonly dialect: ShellDialect | null;
  public readonly output: string | null;

  public constructor(command: string, dialect: ShellDialect | null, output: string | null = null) {
    this.command = command;
    this.dialect = dialect;
    this.output = output;
  }

  public toJson(): JsonObject {
    const file = Object.isNull(this.dialect) ? null : CommandTitleReader.readFileOf(this.command, this.dialect);
    const language = Object.isNull(file) ? null : CommandTitleReader.languageOf(file);
    return {
      [ProtocolResources.shellCommandField]: this.command,
      ...(Object.isNull(this.dialect) ? {} : { [ProtocolResources.shellLanguageField]: Resources.shellLanguages[this.dialect] }),
      ...(Object.isNull(language) ? {} : { [ProtocolResources.shellOutputLanguageField]: language }),
      ...(Object.isNull(this.output) ? {} : { [ProtocolResources.shellOutputField]: this.output })
    };
  }
}
