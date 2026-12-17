/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Draft, MessageAttachment } from "@noldova/teamrun.protocol";

import { ComposerDraft } from "../../src/app/models/composer-draft";
import { PickedAttachment } from "../../src/app/models/picked-attachment";
import { SavedAttachment } from "../../src/app/models/saved-attachment";
import { SampleData } from "./sample-data.fixture";

export class DraftTexts {
  public static stored(text: string): ComposerDraft {
    return ComposerDraft.from(new Draft("c1", text, [new MessageAttachment("first.txt", "text/plain", 1, "D:/first.txt")], [], 2, SampleData.timestamp));
  }

  public static below(stored: string, typed: string): string {
    return new ComposerDraft("c1", typed, []).below(DraftTexts.stored(stored)).text;
  }

  public static merged(content: string, shown: string, typed: string): string {
    return new ComposerDraft("c1", content, []).merged(new ComposerDraft("c1", shown, []), new ComposerDraft("c1", typed, [])).text;
  }

  public static hello(revision: number): Draft {
    return new Draft("c1", "hello", [], [], revision, SampleData.timestamp);
  }

  public static picked(name: string = "notes.txt", text: string = "a"): PickedAttachment {
    return new PickedAttachment(new File([text], name, { type: "text/plain" }));
  }

  public static file(name: string): SavedAttachment {
    return new SavedAttachment(new MessageAttachment(name, "text/plain", 1, `D:/data/${name}`));
  }
}
