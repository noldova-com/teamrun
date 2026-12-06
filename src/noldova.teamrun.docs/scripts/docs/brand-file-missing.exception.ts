/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ProcessException } from "../../../../scripts/processes/process.exception.ts";

export class BrandFileMissingException extends ProcessException {
  public constructor(file: string) {
    super(`The installed @noldova/brand has no ${file}, which the docs site shows; pin a version that has it and run npm ci.`);
  }
}
