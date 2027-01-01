/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createRequire } from "node:module";
import { createInterface } from "node:readline";

import { JsonReader } from "@noldova/context.json";

import type { ISherpa } from "../../interfaces/voice/i-sherpa.js";
import { SherpaHearing } from "./sherpa-hearing.js";
import { SherpaSpeech } from "./sherpa-speech.js";
import { VoiceEngine } from "./voice-engine.js";
import { VoiceFolder } from "./voice-folder.js";

const folder = new VoiceFolder(String(process.argv.at(-1)));
const sherpa: ISherpa = createRequire(import.meta.url)(folder.library);
const engine = new VoiceEngine(new SherpaHearing(sherpa, folder), new SherpaSpeech(sherpa, folder), t => process.stdout.write(`${JSON.stringify(t)}\n`));
createInterface({ input: process.stdin }).on("line", t => engine.take(JsonReader.parse(t))).on("close", () => process.exit());
