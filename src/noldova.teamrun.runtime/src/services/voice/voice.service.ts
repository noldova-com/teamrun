/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import type { IRuntimePartContext } from "@noldova/desktop.runtime";
import { type ITimer, NodeTimer } from "@noldova/teamrun.core";

import type { IHearingListener } from "../../interfaces/voice/i-hearing-listener.js";
import type { ISpeechListener } from "../../interfaces/voice/i-speech-listener.js";
import { DictationRequest } from "./dictation-request.js";
import { SpeechRequest } from "./speech-request.js";
import { VoiceFolder } from "./voice-folder.js";
import { VoiceRequests } from "./voice-requests.js";
import { VoiceResources } from "./voice-resources.js";

export class VoiceService {
  private readonly requests: VoiceRequests;

  public constructor(context: IRuntimePartContext, folder: VoiceFolder, timer: ITimer = new NodeTimer()) {
    this.requests = new VoiceRequests(context, folder, timer);
  }

  public static of(context: IRuntimePartContext, isOn: boolean = VoiceResources.isOn): VoiceService | null {
    return isOn ? new VoiceService(context, new VoiceFolder(path.join(context.moduleFolder, VoiceResources.folder))) : null;
  }

  public hear(listener: IHearingListener): DictationRequest {
    return new DictationRequest(this.requests, listener);
  }

  public say(listener: ISpeechListener): SpeechRequest {
    return new SpeechRequest(this.requests, listener);
  }

  public closeAsync(): Promise<void> {
    return this.requests.closeAsync();
  }
}
