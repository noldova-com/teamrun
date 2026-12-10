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
  public static readonly sourcesFileName: string = "sources.json";
  public static readonly sessionsFolderName: string = "local-sessions";
  public static readonly modelExtension: string = ".gguf";
  public static readonly loopback: string = "127.0.0.1";
  public static readonly managedSource: string = "this-pc";
  public static readonly managedSourceName: string = "This PC";
  public static readonly modelSeparator: string = "/";
  public static readonly contextSize: number = 65536;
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
  public static readonly usualSources: readonly { readonly name: string; readonly address: string }[] = [
    { name: "Ollama", address: "http://127.0.0.1:11434" },
    { name: "LM Studio", address: "http://127.0.0.1:1234" }];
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
  public static readonly noModels: string = "No local model found. Put a GGUF file in the models folder, or start Ollama or LM Studio, or add an address to sources.json.";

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

  public static formatUserRunDescription(source: string, address: string): string {
    return `${source} · ${address}`;
  }

  public static formatTooManySteps(steps: number): string {
    return `Stopped after ${String(steps)} tool steps in one reply.`;
  }

  public static formatAttachmentsDropped(count: number): string {
    return `${String(count)} attachment(s) weren't sent: this model reads text only, or the files aren't images.`;
  }
}
