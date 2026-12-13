/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { Instruction, InstructionEditParams, InstructionKeyParams } from "@noldova/teamrun.protocol";

export interface IInstructionsService {
  listAsync(): Promise<readonly Instruction[]>;
  editAsync(params: InstructionEditParams): Promise<Instruction>;
  resetAsync(params: InstructionKeyParams): Promise<void>;
  keepAsync(params: InstructionKeyParams): Promise<Instruction>;
}
