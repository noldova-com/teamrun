/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { VoiceResources } from "../services/voice/voice-resources.js";
import { RuntimeException } from "./runtime.exception.js";

export class VoiceAnswerException extends RuntimeException {
  public override readonly name: string = "VoiceAnswerException";

  public constructor() {
    super(VoiceResources.answerUnexpected);
  }
}
