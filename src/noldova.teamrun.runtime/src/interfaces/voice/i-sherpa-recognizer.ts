/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ISherpaHeard } from "./i-sherpa-heard.js";
import type { ISherpaStream } from "./i-sherpa-stream.js";

export interface ISherpaRecognizer {
  createStream(): ISherpaStream;
  decodeAsync(stream: ISherpaStream): Promise<ISherpaHeard>;
}
