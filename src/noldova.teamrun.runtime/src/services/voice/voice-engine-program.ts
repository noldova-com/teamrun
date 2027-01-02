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
import type { IVoiceProgramHost } from "../../interfaces/voice/i-voice-program-host.js";
import { SherpaHearing } from "./sherpa-hearing.js";
import { SherpaSpeech } from "./sherpa-speech.js";
import { VoiceEngine } from "./voice-engine.js";
import { VoiceFolder } from "./voice-folder.js";
import { VoiceResources } from "./voice-resources.js";

export class VoiceEngineProgram {
  private readonly host: IVoiceProgramHost;

  public constructor(host: IVoiceProgramHost = process) {
    this.host = host;
  }

  public run(main: boolean, root: string): void {
    if (!main)
      return;
    const folder = new VoiceFolder(root);
    const sherpa: ISherpa = createRequire(import.meta.url)(folder.library);
    const engine = new VoiceEngine(new SherpaHearing(sherpa, folder), new SherpaSpeech(sherpa, folder),
      t => this.host.stdout.write(`${JSON.stringify(t)}${VoiceResources.lineEnd}`));
    createInterface({ input: this.host.stdin }).on(VoiceResources.lineEvent, (t: string) => engine.take(JsonReader.parse(t)))
      .on(VoiceResources.closeEvent, () => this.host.exit());
  }
}
