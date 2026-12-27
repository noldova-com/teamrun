/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject, type JsonValue } from "@noldova/context.json";
import { Assert } from "@noldova/context.testing";
import { Resources as CoreResources } from "@noldova/teamrun.core";
import { ObservedSettings, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { AcpTurn, type IAcpAgent } from "@noldova/teamrun.providers";

import { RecordingTurnListener } from "./recording-turn-listener.fixture.js";

export class AcpTypedSteps {
  public static async expectNamedAndMaskedAsync(agent: IAcpAgent, messages: readonly JsonObject[]): Promise<void> {
    const listener = await AcpTypedSteps.expectMaskedAsync(agent, messages);

    Assert.areEqual(JSON.stringify([["Used terminal_write", "terminal_write", { terminal_id: "t-1", keys: CoreResources.maskedSecret }],
      ["Used browser_type", "browser_type", { reference: "e1", text: CoreResources.maskedSecret }]]),
    JSON.stringify([AcpTypedSteps.lastOf(listener, "-1"), AcpTypedSteps.lastOf(listener, "-2")]));
  }

  public static async expectMaskedAsync(agent: IAcpAgent, messages: readonly JsonObject[]): Promise<RecordingTurnListener> {
    const listener = new RecordingTurnListener();
    const kind = agent.descriptor.id;
    const turn = new AcpTurn(kind, kind, agent.toolTitle, listener, new AbortController().signal, 1, undefined, null, undefined, undefined,
      undefined, null, null, undefined, [], t => agent.mcpToolOf?.(t) ?? null);
    await turn.beginAsync("s", false, new ObservedSettings(kind, null, null, null));
    for (const message of messages.map(t => JsonReader.fromValue(t))) {
      const params = JsonReader.fromValue({ sessionId: "s", ...message.readObject("params").toJson() });
      if (message.hasField("id"))
        await turn.onRequest(message.readNonBlankString("id"), message.readNonBlankString("method"), params);
      else
        await turn.onNotificationAsync(message.readNonBlankString("method"), params);
    }

    Assert.isFalse(JSON.stringify(listener.details.map(t => [t.text, t.payload])).includes("made-up"));
    Assert.areEqual(messages.filter(t => Object.hasOwn(t, "id")).length, listener.asks.length);
    for (const hidden of listener.asks.map(t => t.hidden)) {
      Assert.isNotNull(hidden);
      Assert.isFalse(JSON.stringify(hidden).includes("made-up"), JSON.stringify(hidden));
    }
    return listener;
  }

  private static lastOf(listener: RecordingTurnListener, id: string): JsonValue {
    const step = JsonReader.fromValue(listener.details.filter(t => t.providerItemId?.endsWith(id) === true).at(-1)?.payload ?? {}).toJson();
    return [step["title"] ?? null, step[ProtocolResources.servedToolField] ?? null, step[ProtocolResources.servedInputField] ?? null];
  }
}
