/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";

import type { SampleMethods } from "./sample-methods.fixture.js";

export class SampleContents {
  private static readonly REQUESTED: readonly string[] = ["kind", "model", "effort", "speed", "mode"];

  private readonly methods: SampleMethods;
  private readonly decided: readonly JsonReader[];
  private readonly names: Map<string, string> = new Map();

  public constructor(methods: SampleMethods, decided: readonly JsonReader[] = []) {
    this.methods = methods;
    this.decided = decided;
  }

  public async readAsync(): Promise<JsonObject> {
    const providers = await this.methods.listAsync("providerList");
    const teammates = await this.methods.listAsync("teammateList");
    const projects = (await this.methods.listAsync("projectList")).map(t => t.readObject("project"));
    for (const provider of providers)
      this.names.set(provider.readString("id"), provider.readString("label"));
    for (const named of [...teammates, ...projects])
      this.names.set(named.readString("id"), named.readString("name"));
    const chats = (await Promise.all([null, ...projects.map(t => t.readString("id"))].map(t => this.methods.listAsync("chatList", { projectId: t })))).flat();
    for (const chat of chats)
      this.names.set(chat.readString("id"), chat.readString("title"));
    return {
      providers: SampleContents.sort(providers.map(t => this.pick(t, ["kind", "label", "profileDir", "enabled", "ownMcpServers"]))),
      teammates: SampleContents.sort(teammates.map(t => this.pick(t, ["name", "role", "providerId", "harness", "model", "effort", "sustain", "fallbacks"]))),
      projects: SampleContents.sort(projects.map(t => this.pick(t, ["name", "rootPath"]))),
      projectsLayout: this.nameIn(await this.methods.callAsync("projectsLayoutRead")),
      chats: SampleContents.sort(await Promise.all(chats.map(t => this.readChatAsync(t)))),
      readingPositions: SampleContents.sort((await this.methods.listAsync("readingPositionList"))
        .map(t => this.pick(t, ["chatId", "messageId", "sequence", "distance"]))),
      composerDefault: this.nameIn(await this.methods.callAsync("composerDefaultRead")),
      defaultTeammate: this.nameIn(await this.methods.callAsync("defaultTeammateRead")),
      mcpServers: SampleContents.sort((await this.methods.listAsync("sharedMcpServerList"))
        .map(t => this.pick(t.readObject("server"), ["definition", "providerIds", "teammates"]))),
      ...(this.methods.has("organizationList") ? { organizations: await this.readOrganizationsAsync() } : {})
    };
  }

  private async readChatAsync(chat: JsonReader): Promise<JsonObject> {
    const chatId = chat.readString("id");
    const messages = await this.methods.messagesAsync(chatId);
    for (const message of messages)
      this.names.set(message.readString("id"), `${chat.readString("title")} message ${message.readInteger("sequence")}`);
    const waiting = await this.methods.readAsync("waitingMessageList", { chatId });
    return {
      ...this.pick(chat, ["title", "projectId", "planFirst"]),
      members: SampleContents.sort((await this.methods.listAsync("chatListMembers", { chatId })).map(t => this.pick(t, ["teammateId", "mode"]))),
      messages: await Promise.all(messages.map(t => this.readMessageAsync(chatId, t))),
      approvals: (await this.readApprovalsAsync(chatId, messages))
        .map(t => this.pick(t, ["messageId", "kind", "summary", "payload", "options", "status", "decision"])),
      draft: await this.readDraftAsync(chatId),
      waiting: waiting.readObjectArray("messages").map(t => ({ ...this.pick(t, ["delivery"]), ...this.readWaiting(t.readObject("message")) }))
    };
  }

  private async readApprovalsAsync(chatId: string, messages: readonly JsonReader[]): Promise<readonly JsonReader[]> {
    const ids = messages.map(t => t.readString("id"));
    if (this.decided.length > 0)
      return this.decided.filter(t => ids.includes(t.readString("messageId")));
    return (await Promise.all(ids.map(messageId => this.methods.listAsync("approvalList", { chatId, messageId })))).flat();
  }

  private async readMessageAsync(chatId: string, message: JsonReader): Promise<JsonObject> {
    const steps = message.readObjectArray("details").map(t => this.pick(t, ["kind", "text", "payload"]));
    const fields = this.pick(message, ["sequence", "author", "status", "inReplyTo", "teammateId", "teammateName", "sender"]);
    const mentions = message.hasField("mentions") ? message.readObjectArray("mentions") : [];
    const provenance = message.readNullableObject("provenance");
    return {
      ...fields,
      mentions: mentions.map(t => this.pick(t, ["teammateId", "name"])),
      provenance: Object.isNull(provenance) ? null : {
        ...this.pick(provenance, ["providerId", "nativeSessionId", "resumedNativeSession"]),
        requested: this.pick(provenance.readObject("requested"), SampleContents.REQUESTED),
        observed: this.pick(provenance.readObject("observed"), ["kind", "model", "effort"])
      },
      details: steps,
      attachments: await this.readAttachmentsAsync(chatId, message)
    };
  }

  private readWaiting(message: JsonReader): JsonObject {
    const requested = message.readNullableObject("requested");
    return {
      ...this.pick(message, ["text", "providerId", "mentionedTeammateIds", "responderTeammateId"]),
      requested: Object.isNull(requested) ? null : this.pick(requested, SampleContents.REQUESTED)
    };
  }

  private async readDraftAsync(chatId: string): Promise<JsonObject | null> {
    const answer: JsonObject = { state: await this.methods.callAsync("draftRead", { chatId, windowKey: "update-test", unansweredId: null }) };
    const read = JsonReader.fromValue(answer).readNullableObject("state");
    if (Object.isNull(read))
      return null;
    const draft = read.hasField("draft") ? read.readNullableObject("draft") : read;
    return Object.isNull(draft) ? null : { ...this.pick(draft, ["text", "missing"]), attachments: await this.readAttachmentsAsync(chatId, draft) };
  }

  private readAttachmentsAsync(chatId: string, owner: JsonReader): Promise<JsonObject[]> {
    const attachments = owner.hasField("attachments") ? owner.readObjectArray("attachments") : [];
    return Promise.all(attachments.map(async t => {
      const content = await this.methods.readAsync("attachmentRead", { chatId, path: t.readString("path") });
      return { ...this.pick(t, ["name", "mediaType", "size", "width", "height"]), data: content.readString("data") };
    }));
  }

  private async readOrganizationsAsync(): Promise<JsonValue> {
    const organizations = await this.methods.listAsync("organizationList");
    for (const organization of organizations)
      for (const named of [organization, ...organization.readObjectArray("nodeTypes"), ...organization.readObjectArray("departments")])
        this.names.set(named.readString("id"), named.readString("name"));
    return Promise.all(organizations.map(async t => ({
      ...this.pick(t, ["name", "folder"]),
      nodeTypes: SampleContents.sort(t.readObjectArray("nodeTypes").map(u => this.pick(u, ["name", "icon"]))),
      departments: SampleContents.sort(t.readObjectArray("departments").map(u => this.pick(u, ["name", "typeId", "parent", "leaderId"]))),
      placements: SampleContents.sort(t.readObjectArray("placements").map(u => this.pick(u, ["teammateId", "parent", "order"]))),
      layout: this.nameIn(await this.methods.callAsync("organizationLayoutRead", { organizationId: t.readString("id") }))
    })));
  }

  private pick(reader: JsonReader, fields: readonly string[]): JsonObject {
    return Object.fromEntries(fields.map(t => [t, reader.hasField(t) ? this.nameIn(reader.readValue(t)) : null]));
  }

  private nameIn(value: JsonValue): JsonValue {
    if (Object.isString(value))
      return this.names.get(value) ?? value;
    if (Array.isArray(value))
      return value.map(t => this.nameIn(t));
    if (Object.isObject(value))
      return Object.fromEntries(Object.entries(value).map(([name, held]) => [this.names.get(name) ?? name, this.nameIn(held)]));
    return value;
  }

  private static sort(values: readonly JsonObject[]): JsonObject[] {
    return [...values].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
}
