/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { LocalResources } from "./local-resources.js";

export class LocalModelFacts {
  public readonly contextLength: number | null;
  public readonly images: boolean;

  public constructor(contextLength: number | null, images: boolean) {
    this.contextLength = contextLength;
    this.images = images;
  }

  public static async readAsync(address: string, id: string, signal: AbortSignal, key: string | null): Promise<LocalModelFacts> {
    try {
      return await LocalModelFacts.askAsync(address, id, signal, key);
    }
    catch {
      signal.throwIfAborted();
      return new LocalModelFacts(null, false);
    }
  }

  private static async askAsync(address: string, id: string, signal: AbortSignal, key: string | null): Promise<LocalModelFacts> {
    const studio = await LocalModelFacts.readJsonAsync(`${address}${LocalResources.studioModelsPath}/${encodeURIComponent(id)}`, null, signal, key);
    if (!Object.isNull(studio) && studio.hasField(LocalResources.studioTypeField)) {
      const sees = studio.readString(LocalResources.studioTypeField) === LocalResources.studioVisionType;
      return new LocalModelFacts(LocalModelFacts.studioContextOf(studio), sees);
    }
    const shown = await LocalModelFacts.readJsonAsync(`${address}${LocalResources.ollamaShowPath}`, JSON.stringify({ model: id }), signal, key);
    if (!Object.isNull(shown) && shown.hasField(LocalResources.ollamaCapabilitiesField)) {
      const running = await LocalModelFacts.readJsonAsync(`${address}${LocalResources.ollamaRunningPath}`, null, signal, key);
      const loaded = Object.isNull(running) ? null : LocalModelFacts.ollamaLoadedContextOf(running, id);
      return new LocalModelFacts(Object.isNull(loaded) ? LocalModelFacts.ollamaSetContextOf(shown) : loaded,
        shown.readStringArray(LocalResources.ollamaCapabilitiesField).includes(LocalResources.ollamaVisionCapability));
    }
    const props = await LocalModelFacts.readJsonAsync(`${address}${LocalResources.propsPath}`, null, signal, key);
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

  private static async readJsonAsync(url: string, body: string | null, signal: AbortSignal, key: string | null): Promise<JsonReader | null> {
    const timed = AbortSignal.any([signal, AbortSignal.timeout(LocalResources.probeTimeout)]);
    const headers = LocalResources.headersOf(key);
    try {
      const response = await fetch(url, Object.isNull(body) ? { headers, signal: timed, redirect: LocalResources.noRedirects }
        : { method: LocalResources.postMethod, headers: { ...LocalResources.jsonHeaders, ...headers }, body, signal: timed,
          redirect: LocalResources.noRedirects });
      return response.ok ? JsonReader.fromValue(await response.json()) : null;
    }
    catch {
      signal.throwIfAborted();
      return null;
    }
  }
}
