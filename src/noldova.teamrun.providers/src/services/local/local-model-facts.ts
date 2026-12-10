/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import type { LocalEndpoint } from "../../models/local-endpoint.js";
import { LocalResources } from "./local-resources.js";

export class LocalModelFacts {
  public readonly contextLength: number | null;
  public readonly images: boolean;

  public constructor(contextLength: number | null, images: boolean) {
    this.contextLength = contextLength;
    this.images = images;
  }

  public static async readAsync(endpoint: LocalEndpoint, id: string, signal: AbortSignal): Promise<LocalModelFacts> {
    try {
      return await LocalModelFacts.askAsync(endpoint, id, signal);
    }
    catch {
      signal.throwIfAborted();
      return new LocalModelFacts(null, false);
    }
  }

  private static async askAsync(endpoint: LocalEndpoint, id: string, signal: AbortSignal): Promise<LocalModelFacts> {
    const address = endpoint.address;
    const studio = await LocalModelFacts.readJsonAsync(endpoint, `${address}${LocalResources.studioModelsPath}/${encodeURIComponent(id)}`, null, signal);
    if (!Object.isNull(studio) && studio.hasField(LocalResources.studioTypeField)) {
      const sees = studio.readString(LocalResources.studioTypeField) === LocalResources.studioVisionType;
      return new LocalModelFacts(LocalModelFacts.studioContextOf(studio), sees);
    }
    const shown = await LocalModelFacts.readJsonAsync(endpoint, `${address}${LocalResources.ollamaShowPath}`, JSON.stringify({ model: id }), signal);
    if (!Object.isNull(shown) && shown.hasField(LocalResources.ollamaCapabilitiesField)) {
      const running = await LocalModelFacts.readJsonAsync(endpoint, `${address}${LocalResources.ollamaRunningPath}`, null, signal);
      const loaded = Object.isNull(running) ? null : LocalModelFacts.ollamaLoadedContextOf(running, id);
      return new LocalModelFacts(Object.isNull(loaded) ? LocalModelFacts.ollamaSetContextOf(shown) : loaded,
        shown.readStringArray(LocalResources.ollamaCapabilitiesField).includes(LocalResources.ollamaVisionCapability));
    }
    const props = await LocalModelFacts.readJsonAsync(endpoint, `${address}${LocalResources.propsPath}`, null, signal);
    if (!Object.isNull(props) && props.hasField(LocalResources.llamaSettingsField))
      return LocalModelFacts.llamaServerFactsOf(props);
    return new LocalModelFacts(null, false);
  }

  private static llamaServerFactsOf(props: JsonReader): LocalModelFacts {
    const settings = props.readObject(LocalResources.llamaSettingsField);
    const context = settings.hasField(LocalResources.llamaContextField) ? settings.readInteger(LocalResources.llamaContextField) : null;
    const modalities = props.hasField(LocalResources.llamaModalitiesField) ? props.readObject(LocalResources.llamaModalitiesField) : null;
    const images = !Object.isNull(modalities) && modalities.hasField(LocalResources.llamaVisionField)
      && modalities.readBoolean(LocalResources.llamaVisionField);
    return new LocalModelFacts(Object.isNull(context) || context <= 0 ? null : context, images);
  }

  private static studioContextOf(model: JsonReader): number | null {
    if (!model.hasField(LocalResources.studioLoadedContextField) || model.readString(LocalResources.studioStateField) !== LocalResources.studioLoadedState)
      return null;
    return model.readInteger(LocalResources.studioLoadedContextField);
  }

  private static ollamaLoadedContextOf(running: JsonReader, id: string): number | null {
    const entry = running.readObjectArray(LocalResources.ollamaModelsField).find(t => t.readString(LocalResources.ollamaNameField) === id);
    return Object.isUndefined(entry) || !entry.hasField(LocalResources.ollamaContextField) ? null : entry.readInteger(LocalResources.ollamaContextField);
  }

  private static ollamaSetContextOf(shown: JsonReader): number | null {
    const parameters = shown.hasField(LocalResources.ollamaParametersField) ? shown.readString(LocalResources.ollamaParametersField) : String.empty;
    const match = LocalResources.ollamaContextParameterPattern.exec(parameters);
    return Object.isNull(match) ? null : Number(match[1]);
  }

  private static async readJsonAsync(endpoint: LocalEndpoint, url: string, body: string | null, signal: AbortSignal): Promise<JsonReader | null> {
    const timed = AbortSignal.any([signal, AbortSignal.timeout(LocalResources.probeTimeout)]);
    try {
      const response = await fetch(url, Object.isNull(body) ? { headers: endpoint.headers, signal: timed, redirect: LocalResources.noRedirects }
        : { method: LocalResources.postMethod, headers: endpoint.headers, body, signal: timed, redirect: LocalResources.noRedirects });
      return response.ok ? JsonReader.fromValue(await response.json()) : null;
    }
    catch {
      signal.throwIfAborted();
      return null;
    }
  }
}
