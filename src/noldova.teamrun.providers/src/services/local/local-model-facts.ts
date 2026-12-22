/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { LocalEndpoint } from "../../models/local-endpoint.js";
import { LocalResources } from "./local-resources.js";
import { LocalThinking } from "./local-thinking.js";

export class LocalModelFacts {
  public readonly contextLength: number | null;
  public readonly images: boolean;
  public readonly thinking: LocalThinking;

  public constructor(contextLength: number | null, images: boolean, thinking: LocalThinking = LocalThinking.unnamed) {
    this.contextLength = contextLength;
    this.images = images;
    this.thinking = thinking;
  }

  public static async readAsync(address: string, id: string, signal: AbortSignal): Promise<LocalModelFacts> {
    try {
      return await LocalModelFacts.askAsync(address, id, signal);
    }
    catch {
      signal.throwIfAborted();
      return new LocalModelFacts(null, false);
    }
  }

  public static async readThinkingAsync(endpoint: LocalEndpoint, id: string, signal: AbortSignal): Promise<LocalThinking> {
    const props = await LocalModelFacts.readJsonAsync(endpoint, LocalResources.propsPath, null, signal);
    return Object.isNull(props) ? LocalThinking.unnamed : await LocalModelFacts.llamaThinkingOfAsync(props, endpoint, id, signal);
  }

  private static async askAsync(address: string, id: string, signal: AbortSignal): Promise<LocalModelFacts> {
    const endpoint = new LocalEndpoint(address, null);
    const studio = await LocalModelFacts.readJsonAsync(endpoint, `${LocalResources.studioModelsPath}/${encodeURIComponent(id)}`, null, signal);
    if (!Object.isNull(studio) && studio.hasField(LocalResources.studioTypeField)) {
      const sees = studio.readString(LocalResources.studioTypeField) === LocalResources.studioVisionType;
      return new LocalModelFacts(LocalModelFacts.studioContextOf(studio), sees, await LocalModelFacts.studioThinkingOfAsync(endpoint, id, signal));
    }
    const shown = await LocalModelFacts.readJsonAsync(endpoint, LocalResources.ollamaShowPath, JSON.stringify({ model: id }), signal);
    if (!Object.isNull(shown) && shown.hasField(LocalResources.ollamaCapabilitiesField)) {
      const running = await LocalModelFacts.readJsonAsync(endpoint, LocalResources.ollamaRunningPath, null, signal);
      const loaded = Object.isNull(running) ? null : LocalModelFacts.ollamaLoadedContextOf(running, id);
      return new LocalModelFacts(Object.isNull(loaded) ? LocalModelFacts.ollamaSetContextOf(shown) : loaded,
        shown.readStringArray(LocalResources.ollamaCapabilitiesField).includes(LocalResources.ollamaVisionCapability), LocalThinking.ofOllama(shown));
    }
    const props = await LocalModelFacts.readJsonAsync(endpoint, LocalResources.propsPath, null, signal);
    if (!Object.isNull(props) && props.hasField(LocalResources.llamaSettingsField))
      return LocalModelFacts.llamaServerFactsOf(props, await LocalModelFacts.llamaThinkingOfAsync(props, endpoint, id, signal));
    return new LocalModelFacts(null, false);
  }

  private static llamaServerFactsOf(props: JsonReader, thinking: LocalThinking): LocalModelFacts {
    const settings = props.readObject(LocalResources.llamaSettingsField);
    const context = settings.hasField(LocalResources.llamaContextField) ? settings.readInteger(LocalResources.llamaContextField) : null;
    const modalities = props.hasField(LocalResources.llamaModalitiesField) ? props.readObject(LocalResources.llamaModalitiesField) : null;
    const images = !Object.isNull(modalities) && modalities.hasField(LocalResources.llamaVisionField)
      && modalities.readBoolean(LocalResources.llamaVisionField);
    return new LocalModelFacts(Object.isNull(context) || context <= 0 ? null : context, images, thinking);
  }

  private static async llamaThinkingOfAsync(props: JsonReader, endpoint: LocalEndpoint, id: string, signal: AbortSignal): Promise<LocalThinking> {
    const capabilities = LocalThinking.objectOf(props, LocalResources.templateCapabilitiesField);
    const listed = Object.isNull(capabilities) ? null : LocalThinking.listOf(capabilities, LocalResources.templateLevelsField);
    const levels = (listed ?? []).filter(t => Object.isString(t));
    if (levels.length === 0)
      return LocalThinking.unnamed;
    const turnsOff = !levels.includes(LocalResources.noneEffort) && await LocalModelFacts.turnsThinkingOffAsync(endpoint, id, signal);
    return LocalThinking.ofLlamaServer(levels, turnsOff);
  }

  private static async turnsThinkingOffAsync(endpoint: LocalEndpoint, id: string, signal: AbortSignal): Promise<boolean> {
    const prompts = await Promise.all([true, false].map(t => LocalModelFacts.promptOfAsync(endpoint, id, t, signal)));
    return !prompts.includes(null) && new Set(prompts).size > 1;
  }

  private static async promptOfAsync(endpoint: LocalEndpoint, id: string, thinking: boolean, signal: AbortSignal): Promise<string | null> {
    const rendered = await LocalModelFacts.readJsonAsync(endpoint, LocalResources.applyTemplatePath, JSON.stringify({
      [LocalResources.modelField]: id,
      [LocalResources.messagesField]: [{ [LocalResources.roleField]: LocalResources.userRole, [LocalResources.contentField]: LocalResources.templateCheckText }],
      [LocalResources.templateArgumentsField]: { [LocalResources.enableThinkingField]: thinking }
    }), signal);
    const prompt = !Object.isNull(rendered) && rendered.hasField(LocalResources.templatePromptField)
      ? rendered.readValue(LocalResources.templatePromptField) : null;
    return Object.isString(prompt) ? prompt : null;
  }

  private static async studioThinkingOfAsync(endpoint: LocalEndpoint, id: string, signal: AbortSignal): Promise<LocalThinking> {
    const answer = await LocalModelFacts.readJsonAsync(endpoint, LocalResources.studioListPath, null, signal);
    if (Object.isNull(answer) || Object.isNull(LocalThinking.listOf(answer, LocalResources.ollamaModelsField)))
      return LocalThinking.unnamed;
    const model = answer.readObjectArray(LocalResources.ollamaModelsField).find(t =>
      t.hasField(LocalResources.studioKeyField) && t.readValue(LocalResources.studioKeyField) === id);
    return Object.isUndefined(model) ? LocalThinking.unnamed : LocalThinking.ofStudio(model);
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

  private static async readJsonAsync(endpoint: LocalEndpoint, path: string, body: string | null, signal: AbortSignal): Promise<JsonReader | null> {
    const timed = AbortSignal.any([signal, AbortSignal.timeout(LocalResources.probeTimeout)]);
    try {
      const response = await fetch(`${endpoint.address}${path}`, Object.isNull(body) ? { headers: endpoint.headers, signal: timed, redirect: LocalResources.noRedirects }
        : { method: LocalResources.postMethod, headers: endpoint.headers, body, signal: timed, redirect: LocalResources.noRedirects });
      return response.ok ? JsonReader.fromValue(await response.json()) : null;
    }
    catch {
      signal.throwIfAborted();
      return null;
    }
  }
}
