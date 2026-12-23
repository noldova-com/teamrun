/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface IClaudeMessageStateFrame {
  readonly type: "command_lifecycle";
  readonly command_uuid?: unknown;
  readonly state?: unknown;
}
