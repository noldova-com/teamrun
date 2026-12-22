/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IApprovalsService } from "../../interfaces/i-approvals.service.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { IProjectsService } from "../../interfaces/i-projects.service.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import type { ITurnToolSessions } from "../../interfaces/i-turn-tool-sessions.js";
import type { DatabaseContext } from "../database-context.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import type { AttachmentStore } from "./attachment-store.js";
import type { ReplyCheckpoints } from "./reply-checkpoints.js";
import type { ReplyPlaces } from "./reply-places.js";
import type { TurnMemories } from "./turn-memories.js";

export class EngineServices {
  public readonly context: DatabaseContext;
  public readonly projects: IProjectsService;
  public readonly chats: IChatsService;
  public readonly messages: IMessagesService;
  public readonly approvals: IApprovalsService;
  public readonly providers: IProvidersService;
  public readonly teammates: ITeammatesService;
  public readonly registry: ProviderKindRegistry;
  public readonly events: IEventSink;
  public readonly tools: ITurnToolSessions | null;
  public readonly log: ILog | null;
  public readonly checkpoints: ReplyCheckpoints | null;
  public readonly attachments: AttachmentStore;
  public readonly memories: TurnMemories;
  public readonly places: ReplyPlaces;

  public constructor(context: DatabaseContext, projects: IProjectsService, chats: IChatsService, messages: IMessagesService, approvals: IApprovalsService,
    providers: IProvidersService, teammates: ITeammatesService, registry: ProviderKindRegistry, events: IEventSink, tools: ITurnToolSessions | null,
    log: ILog | null, checkpoints: ReplyCheckpoints | null, attachments: AttachmentStore, memories: TurnMemories, places: ReplyPlaces) {
    this.context = context;
    this.projects = projects;
    this.chats = chats;
    this.messages = messages;
    this.approvals = approvals;
    this.providers = providers;
    this.teammates = teammates;
    this.registry = registry;
    this.events = events;
    this.tools = tools;
    this.log = log;
    this.checkpoints = checkpoints;
    this.attachments = attachments;
    this.memories = memories;
    this.places = places;
  }
}
