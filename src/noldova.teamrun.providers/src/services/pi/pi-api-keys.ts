/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader, type JsonValue } from "@noldova/context.json";
import type { IProviderApiKeys } from "@noldova/teamrun.core";
import type { Provider } from "@noldova/teamrun.protocol";

import { SignInException } from "../../exceptions/sign-in.exception.js";
import { PiKeyEntry } from "../../models/pi-key-entry.js";
import { PiKeyHold } from "../../models/pi-key-hold.js";
import { Resources } from "../../resources.js";
import { ApiKeyCommand } from "../keys/api-key-command.js";
import { ApiKeyServer } from "../keys/api-key-server.js";
import { PiAuthFile } from "./pi-auth-file.js";

export class PiApiKeys {
  private readonly apiKeys: IProviderApiKeys | null;
  private readonly server: ApiKeyServer;
  private readonly command: ApiKeyCommand;
  private readonly holds: Map<string, PiKeyHold> = new Map();

  public constructor(apiKeys: IProviderApiKeys | null, folder: string, command: ApiKeyCommand = new ApiKeyCommand(process.platform),
    server: ApiKeyServer = new ApiKeyServer(apiKeys, folder)) {
    this.apiKeys = apiKeys;
    this.server = server;
    this.command = command;
  }

  public async holdAsync(provider: Provider | null): Promise<void> {
    const apiKeys = this.apiKeys;
    if (Object.isNull(provider) || Object.isNull(apiKeys))
      return;
    const held = this.holds.get(provider.id);
    if (!Object.isUndefined(held)) {
      held.count += 1;
      await held.ready;
      return;
    }
    const hold = new PiKeyHold(this.setUpAsync(provider, apiKeys));
    this.holds.set(provider.id, hold);
    try {
      await hold.ready;
    }
    catch (error) {
      this.holds.delete(provider.id);
      throw error;
    }
  }

  public async releaseAsync(provider: Provider | null | undefined): Promise<void> {
    if (Object.isNullOrUndefined(provider))
      return;
    const hold = this.holds.get(provider.id);
    if (Object.isUndefined(hold))
      return;
    hold.count -= 1;
    if (hold.count > 0)
      return;
    this.holds.delete(provider.id);
    const entry = await hold.ready;
    if (Object.isNull(entry))
      return;
    try {
      await new PiAuthFile(provider.profileDir).changeAsync(t => PiApiKeys.remove(t, entry));
    }
    finally {
      await this.server.revokeAsync(entry.grant);
    }
  }

  public async sweepAsync(provider: Provider): Promise<void> {
    if (Object.isNull(this.apiKeys))
      return;
    await this.holds.get(provider.id)?.ready.catch(() => null);
    if (!this.holds.has(provider.id))
      await PiApiKeys.removeLeftoversAsync(new PiAuthFile(provider.profileDir));
  }

  private async setUpAsync(provider: Provider, apiKeys: IProviderApiKeys): Promise<PiKeyEntry | null> {
    const file = new PiAuthFile(provider.profileDir);
    const vendor = await apiKeys.readVendorAsync(provider);
    const grant = Object.isNull(vendor) ? null : await this.server.issueAsync(provider);
    if (Object.isNull(vendor) || Object.isNull(grant)) {
      await PiApiKeys.removeLeftoversAsync(file);
      return null;
    }
    const entry = new PiKeyEntry(grant, vendor.toLowerCase(), `${Resources.piCommandPrefix}${this.command.posixCommandOf(grant)}`);
    try {
      await file.changeAsync(t => PiApiKeys.write(t, entry));
      return entry;
    }
    catch (error) {
      await this.server.revokeAsync(grant);
      throw error;
    }
  }

  private static async removeLeftoversAsync(file: PiAuthFile): Promise<void> {
    if ([...(await file.readAsync()).values()].some(t => PiApiKeys.isOurs(t)))
      await file.changeAsync(t => PiApiKeys.removeOurs(t));
  }

  private static write(entries: Map<string, JsonValue>, entry: PiKeyEntry): boolean {
    const current = entries.get(entry.credential);
    if (!Object.isUndefined(current) && !PiApiKeys.isOurs(current))
      throw new SignInException(Resources.formatPiOwnSignIn(entry.credential));
    PiApiKeys.removeOurs(entries);
    entries.set(entry.credential, { [Resources.piCredentialTypeField]: Resources.piApiKeyType, [Resources.piCredentialKeyField]: entry.value });
    return true;
  }

  private static remove(entries: Map<string, JsonValue>, entry: PiKeyEntry): boolean {
    return PiApiKeys.keyOf(entries.get(entry.credential)) === entry.value && entries.delete(entry.credential);
  }

  private static removeOurs(entries: Map<string, JsonValue>): boolean {
    const ours = [...entries].filter(([, value]) => PiApiKeys.isOurs(value)).map(([name]) => name);
    for (const name of ours)
      entries.delete(name);
    return ours.length > 0;
  }

  private static isOurs(value: JsonValue | undefined): boolean {
    const key = PiApiKeys.keyOf(value);
    return !Object.isNull(key) && key.startsWith(Resources.piCommandPrefix) && key.includes(Resources.apiKeyScriptName);
  }

  private static keyOf(value: JsonValue | undefined): string | null {
    if (Object.isUndefined(value) || !Object.isPlainObject(value))
      return null;
    const key = JsonReader.fromValue(value).toJson()[Resources.piCredentialKeyField];
    return Object.isString(key) ? key : null;
  }
}
