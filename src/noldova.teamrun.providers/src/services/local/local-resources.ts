/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LocalResources {
  public static readonly kindId: string = "local";
  public static readonly displayName: string = "Local models";
  public static readonly folderVariable: string = "NOLDOVA_MODELS_DIR";
  public static readonly serverFolderVariable: string = "NOLDOVA_LLAMA_SERVER_DIR";
  public static readonly folderSegments: readonly string[] = [".noldova", "models"];
  public static readonly modelsFolderName: string = "models";
  public static readonly serverFolderName: string = "llama-server";
  public static readonly serverFileWindows: string = "llama-server.exe";
  public static readonly serverFilePosix: string = "llama-server";
  public static readonly pidFileName: string = "llama-server.pid";
  public static readonly timingsFileName: string = "timings.jsonl";
  public static readonly sessionsFolderName: string = "local-sessions";
  public static readonly modelExtension: string = ".gguf";
  public static readonly loopback: string = "127.0.0.1";
  public static readonly contextSize: number = 65536;
  public static readonly smallestWindow: number = 2048;
  public static readonly largestWindow: number = 10_000_000;
  public static readonly windowPresets: readonly number[] = [8192, 16384, 32768, 65536, 131072, 262144];
  public static readonly checkTimeout: number = 5000;
  public static readonly serverThreads: number = 8;
  public static readonly checkpointStep: number = 1024;
  public static readonly healthInterval: number = 250;
  public static readonly startTimeout: number = 180000;
  public static readonly probeTimeout: number = 1500;
  public static readonly streamInterval: number = 50;
  public static readonly maxSteps: number = 24;
  public static readonly chatIdPattern: RegExp = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/iu;
  public static readonly thinkingOff: string = "off";
  public static readonly toolTextNote: string = "The model's server couldn't read this model's tool call, so TeamRun asked again and reads the tool calls itself.";
  public static readonly askMode: string = "ask";
  public static readonly readOnlyMode: string = "read-only";
  public static readonly allowAllMode: string = "allow-all";
  public static readonly allowDecision: string = "allow";
  public static readonly denyDecision: string = "deny";
  public static readonly effortModels: RegExp = /gpt-oss/iu;
  public static readonly thinkingOn: string = "on";
  public static readonly thinkingLevels: readonly string[] = ["off", "on"];
  public static readonly thinkingNames: Readonly<Record<string, string>> = { off: "Thinking off", on: "Thinking on" };
  public static readonly helperFilePattern: RegExp = /^(mmproj|mtp|dflash)-/iu;
  public static readonly projectorFilePattern: RegExp = /^mmproj-/iu;
  public static readonly quantSuffix: RegExp = /-(Q\d[\w]*|IQ\d[\w]*|BF16|F16|F32|MXFP4)$/iu;
  public static readonly propsPath: string = "/props";
  public static readonly toolImagesIntro: string = "Images from the tool results above:";
  public static readonly partPattern: RegExp = /-(\d{5})-of-(\d{5})\.gguf$/iu;
  public static readonly firstPart: string = "00001";
  public static readonly modelsPath: string = "/v1/models";
  public static readonly chatPath: string = "/v1/chat/completions";
  public static readonly healthPath: string = "/health";
  public static readonly dataPrefix: string = "data:";
  public static readonly doneData: string = "[DONE]";
  public static readonly noModels: string = "No local model found. Put a GGUF file in the models folder, or add a server's address to this provider.";
  public static readonly managedModelPrefix: string = "this-pc/";
  public static readonly modelExtensionPattern: RegExp = /\.gguf$/iu;
  public static readonly nameSeparatorPattern: RegExp = /[-_]/gu;
  public static readonly dataField: string = "data";
  public static readonly idField: string = "id";
  public static readonly postMethod: string = "POST";
  public static readonly jsonHeaders: Readonly<Record<string, string>> = { "content-type": "application/json" };
  public static readonly studioModelsPath: string = "/api/v0/models";
  public static readonly studioTypeField: string = "type";
  public static readonly studioVisionType: string = "vlm";
  public static readonly studioStateField: string = "state";
  public static readonly studioLoadedState: string = "loaded";
  public static readonly studioLoadedContextField: string = "loaded_context_length";
  public static readonly ollamaShowPath: string = "/api/show";
  public static readonly ollamaRunningPath: string = "/api/ps";
  public static readonly ollamaCapabilitiesField: string = "capabilities";
  public static readonly ollamaVisionCapability: string = "vision";
  public static readonly ollamaModelsField: string = "models";
  public static readonly ollamaNameField: string = "name";
  public static readonly ollamaContextField: string = "context_length";
  public static readonly ollamaParametersField: string = "parameters";
  public static readonly ollamaContextParameterPattern: RegExp = /^num_ctx\s+(\d+)\s*$/mu;
  public static readonly llamaSettingsField: string = "default_generation_settings";
  public static readonly llamaContextField: string = "n_ctx";
  public static readonly llamaModalitiesField: string = "modalities";
  public static readonly llamaVisionField: string = "vision";
  public static readonly ggufMagic: string = "GGUF";
  public static readonly ggufFirstVersion: number = 2;
  public static readonly ggufReadLimit: number = 64 * 1024 * 1024;
  public static readonly ggufArchitectureKey: string = "general.architecture";
  public static readonly ggufContextSuffix: string = ".context_length";
  public static readonly ggufStringType: number = 8;
  public static readonly ggufArrayType: number = 9;
  public static readonly ggufIntegerTypes: readonly number[] = [0, 1, 2, 3, 4, 5, 10, 11];
  public static readonly ggufSignedTypes: readonly number[] = [1, 3, 5, 11];
  public static readonly ggufSizes: readonly (number | undefined)[] = [1, 1, 2, 2, 4, 4, 4, 1, undefined, undefined, 8, 8, 8];

  public static formatServerDown(address: string): string {
    return `The model server at ${address} isn't answering. Start it, or check the provider's server address in Providers.`;
  }

  public static formatServerDescription(address: string): string {
    return `On ${address}`;
  }

  public static formatGgufType(type: number): string {
    return `The GGUF file has a value of unknown type ${String(type)}.`;
  }

  public static formatGgufLength(length: number): string {
    return `The GGUF file ends before ${String(length)} more bytes.`;
  }

  public static formatServerMissing(path: string): string {
    return `llama-server isn't at ${path}.`;
  }

  public static formatServerFailed(reason: string): string {
    return `llama-server couldn't start: ${reason}`;
  }

  public static formatServerEnded(code: number | null, log: string): string {
    return `llama-server ended with ${String(code)} before it was ready: ${log}`;
  }

  public static formatServerSlow(seconds: number): string {
    return `llama-server wasn't ready after ${String(seconds)} s.`;
  }

  public static formatAnswered(status: number, text: string): string {
    return `The model's server answered ${String(status)}: ${text}`;
  }

  public static formatModelMissing(model: string): string {
    return `The local model ${model} isn't available now. Choose another model.`;
  }

  public static readonly imageDropped: string = "[image: this model can't see images]";
  public static readonly imageAttached: string = "[image: shown in the next message]";

  public static formatPartDropped(type: string, uri: string | null = null): string {
    return Object.isNull(uri) ? `[${type}: this model can't read this part]` : `[${type}: ${uri}]`;
  }

  public static formatChatContext(context: string, prompt: string): string {
    return `<chat-context>\n${context}\n</chat-context>\n\n${prompt}`;
  }

  public static formatManagedDescription(size: string): string {
    return `On this PC · ${size} · started by TeamRun`;
  }

  public static formatTooManySteps(steps: number): string {
    return `Stopped after ${String(steps)} tool steps in one reply.`;
  }

  public static formatAttachmentsDropped(count: number): string {
    return `${String(count)} attachment(s) weren't sent: this model reads text only, or the files aren't images.`;
  }
}
