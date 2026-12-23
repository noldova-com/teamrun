/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader } from "@noldova/context.json";
import { DetailKind, MessageDetail, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import recorded from "./recorded-tool-steps.json";
import { SampleData } from "./sample-data.fixture";
import manifest from "../../../noldova.teamrun/module.json";
import { Resources } from "../../src/resources";

export class RecordedToolSteps {
  public static readonly providers: readonly string[] = Object.keys(recorded);
  public static readonly tools: readonly string[] = [...manifest.contributes.tools, ...ProtocolResources.terminalTools,
    ...ProtocolResources.computerUseTools, ...ProtocolResources.browserTools, ...ProtocolResources.gitTools];

  public static own(provider: string, tool: string): readonly MessageDetail[] {
    return RecordedToolSteps.read(provider, Resources.terminalStepTools.includes(tool) ? tool : "own", tool);
  }

  public static foreign(provider: string, tool: string): readonly MessageDetail[] {
    return RecordedToolSteps.read(provider, "foreign", tool);
  }

  private static read(provider: string, step: string, tool: string): readonly MessageDetail[] {
    const steps = JsonReader.parse(JSON.stringify(recorded).replaceAll("{tool}", tool)).readObject(provider);
    return steps.readObjectArray(step).map((t, index) =>
      new MessageDetail(index, t.readOneOf("kind", Object.values(DetailKind)), "Call", t.readObject("payload").toJson(), SampleData.timestamp));
  }
}
