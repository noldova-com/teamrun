/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";

import "@noldova/context.core";
import { JsonException, JsonReader, type JsonValue } from "@noldova/context.json";
import { type IProviderApiKeys, type ISecretWait, SecretWaitStoppedException } from "@noldova/teamrun.core";
import type { ApiKeyVendor, Provider } from "@noldova/teamrun.protocol";

import { ProviderStoppedException } from "../../exceptions/provider-stopped.exception.js";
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
  private readonly marker: string;
  private readonly holds: Map<string, PiKeyHold> = new Map();
  private readonly ending: Set<Promise<void>> = new Set();
  private isClosed: boolean = false;

  public constructor(apiKeys: IProviderApiKeys | null, folder: string, command: ApiKeyCommand = new ApiKeyCommand(process.platform),
    server: ApiKeyServer = new ApiKeyServer(folder)) {
    this.apiKeys = apiKeys;
    this.server = server;
    this.command = command;
    this.marker = Resources.formatPiKeyMarker(join(folder, Resources.apiKeyFolderPrefix));
  }

  public async holdAsync(provider: Provider | null, wait: ISecretWait | null = null): Promise<PiKeyHold | null> {
    const apiKeys = this.apiKeys;
    if (Object.isNull(provider) || Object.isNull(apiKeys))
      return null;
    if (this.isClosed)
      throw new ProviderStoppedException(Resources.piStopped);
    const key = Resources.formatPiKeyHold(provider.id, provider.apiKeyId, provider.profileDir);
    const held = this.holds.get(key);
    if (!Object.isUndefined(held)) {
      held.count += 1;
      await this.readyAsync(held, wait);
      return held;
    }
    const reading = PiApiKeys.readKeyAsync(provider, apiKeys);
    const hold = new PiKeyHold(key, provider, reading, this.setUpAsync(provider, apiKeys, key, reading));
    this.holds.set(key, hold);
    void hold.ready.catch(() => {
      if (this.holds.get(key) === hold)
        this.holds.delete(key);
    });
    await this.readyAsync(hold, wait);
    return hold;
  }

  private async readyAsync(hold: PiKeyHold, wait: ISecretWait | null): Promise<void> {
    wait?.watch(hold.reading);
    try {
      await (wait?.untilStoppedAsync(hold.ready) ?? hold.ready);
    }
    catch (error) {
      if (error instanceof SecretWaitStoppedException)
        void Promise.allSettled([this.releaseAsync(hold)]);
      throw error;
    }
  }

  public async releaseAsync(hold: PiKeyHold | null | undefined): Promise<void> {
    if (Object.isNullOrUndefined(hold))
      return;
    hold.count -= 1;
    if (hold.count > 0 || this.holds.get(hold.key) !== hold)
      return;
    this.holds.delete(hold.key);
    await this.followAsync(this.endAsync(hold));
  }

  public async dropAsync(provider: Provider): Promise<void> {
    if (Object.isNull(this.apiKeys) || this.isClosed)
      return;
    await this.followAsync(this.dropHoldsAsync(provider));
  }

  public async closeAsync(): Promise<void> {
    this.isClosed = true;
    const holds = [...this.holds.values()];
    this.holds.clear();
    const results = await Promise.allSettled([...this.ending, ...holds.map(t => this.endAsync(t))]);
    const failed = results.find(t => t.status === Resources.rejectedStatus);
    if (!Object.isUndefined(failed))
      throw failed.reason;
  }

  private async followAsync(ending: Promise<void>): Promise<void> {
    this.ending.add(ending);
    try {
      await ending;
    }
    finally {
      this.ending.delete(ending);
    }
  }

  private async dropHoldsAsync(provider: Provider): Promise<void> {
    const dropped = [...this.holds.values()].filter(t => t.provider.id === provider.id);
    for (const hold of dropped)
      this.holds.delete(hold.key);
    for (const hold of dropped)
      await this.endAsync(hold);
    await this.removeLeftoversAsync(provider.profileDir, null);
  }

  private static async readKeyAsync(provider: Provider, apiKeys: IProviderApiKeys): Promise<ApiKeyVendor | null> {
    const vendor = await apiKeys.readVendorAsync(provider);
    if (!Object.isNull(vendor) && Object.isNull(await apiKeys.readCurrentAsync(provider)))
      throw new ProviderStoppedException(Resources.piProviderReleased);
    return vendor;
  }

  private async setUpAsync(provider: Provider, apiKeys: IProviderApiKeys, key: string, reading: Promise<ApiKeyVendor | null>): Promise<PiKeyEntry | null> {
    const file = new PiAuthFile(provider.profileDir);
    const vendor = await reading;
    if (Object.isNull(vendor)) {
      await this.removeLeftoversAsync(provider.profileDir, key);
      return null;
    }
    const grant = await this.server.issueReadingAsync(() => apiKeys.readCurrentAsync(provider));
    const entry = new PiKeyEntry(grant, vendor.toLowerCase(), `${Resources.piCommandPrefix}${this.command.posixCommandOf(grant)}`);
    try {
      await file.changeAsync(t => this.write(t, entry));
      return entry;
    }
    catch (error) {
      await this.server.revokeAsync(grant);
      throw error;
    }
  }

  private async endAsync(hold: PiKeyHold): Promise<void> {
    let entry: PiKeyEntry | null;
    try {
      entry = await hold.ready;
    }
    catch {
      return;
    }
    if (Object.isNull(entry))
      return;
    const written = entry;
    try {
      await new PiAuthFile(hold.provider.profileDir).changeAsync(t => PiApiKeys.remove(t, written));
    }
    finally {
      await this.server.revokeAsync(written.grant);
    }
  }

  private async removeLeftoversAsync(folder: string, key: string | null): Promise<void> {
    const file = new PiAuthFile(folder);
    if (await this.mayHoldOursAsync(file))
      await file.changeAsync(t => !this.isHeld(folder, key) && this.removeOurs(t));
  }

  private async mayHoldOursAsync(file: PiAuthFile): Promise<boolean> {
    try {
      return [...(await file.readAsync()).values()].some(t => this.isOurs(t));
    }
    catch (error) {
      if (error instanceof JsonException)
        return true;
      throw error;
    }
  }

  private isHeld(folder: string, key: string | null): boolean {
    return [...this.holds.values()].some(t => t.key !== key && t.provider.profileDir === folder);
  }

  private write(entries: Map<string, JsonValue>, entry: PiKeyEntry): boolean {
    const current = entries.get(entry.credential);
    if (!Object.isUndefined(current) && !this.isOurs(current))
      throw new SignInException(Resources.formatPiOwnSignIn(entry.credential));
    this.removeOurs(entries);
    entries.set(entry.credential, { [Resources.piCredentialTypeField]: Resources.piApiKeyType, [Resources.piCredentialKeyField]: entry.value });
    return true;
  }

  private static remove(entries: Map<string, JsonValue>, entry: PiKeyEntry): boolean {
    return PiApiKeys.keyOf(entries.get(entry.credential)) === entry.value && entries.delete(entry.credential);
  }

  private removeOurs(entries: Map<string, JsonValue>): boolean {
    const ours = [...entries].filter(([, value]) => this.isOurs(value)).map(([name]) => name);
    for (const name of ours)
      entries.delete(name);
    return ours.length > 0;
  }

  private isOurs(value: JsonValue | undefined): boolean {
    const key = PiApiKeys.keyOf(value);
    return !Object.isNull(key) && key.startsWith(Resources.piCommandPrefix) && key.includes(this.marker);
  }

  private static keyOf(value: JsonValue | undefined): string | null {
    if (Object.isUndefined(value) || !Object.isPlainObject(value))
      return null;
    const key = JsonReader.fromValue(value).toJson()[Resources.piCredentialKeyField];
    return Object.isString(key) ? key : null;
  }
}
