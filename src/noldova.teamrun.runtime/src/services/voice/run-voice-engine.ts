/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { VoiceEngineProgram } from "./voice-engine-program.js";

new VoiceEngineProgram().run(import.meta.main, String(process.argv.at(-1)));
