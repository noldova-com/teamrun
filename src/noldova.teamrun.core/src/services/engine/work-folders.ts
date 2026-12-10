/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { ServiceException } from "@noldova/teamrun.services";
import { type Conversation, ErrorCode, ProfileFolderPath } from "@noldova/teamrun.protocol";

import { FolderState } from "../../enums/folder-state.js";
import type { IProjectsService } from "../../interfaces/i-projects.service.js";
import { WorkFolder } from "../../models/work-folder.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { OrganizationService } from "../organization/organization.service.js";
import type { EngineServices } from "./engine-services.js";

export class WorkFolders {
  private readonly context: DatabaseContext;
  private readonly projects: IProjectsService;
  private readonly organization: OrganizationService;

  public constructor(services: EngineServices, organization: OrganizationService) {
    this.context = services.context;
    this.projects = services.projects;
    this.organization = organization;
  }

  public async extraFoldersOfAsync(conversation: Conversation, main: string): Promise<readonly string[]> {
    const folders = conversation.extraFolders.filter(t => !ProfileFolderPath.isSame(t, main));
    const states = await Promise.all(folders.map(t => this.projects.checkFolderAsync(t, null)));
    return folders.filter((_, index) => states[index] === FolderState.Present);
  }

  public async requireWorkFolderAsync(conversation: Conversation, prepare: boolean, transaction?: SqlTransaction): Promise<WorkFolder> {
    if (!Object.isNull(conversation.attachedFolder) || Object.isNull(conversation.projectId))
      return this.unprojectedFolderAsync(conversation, prepare, transaction);
    const folder = await this.findProjectFolderAsync(conversation.projectId, transaction);
    if (Object.isNull(folder))
      throw new ServiceException(ErrorCode.NotFound, Resources.formatProjectNotFound(conversation.projectId), [conversation.projectId]);
    return folder;
  }

  public findWorkFolderAsync(conversation: Conversation, prepare: boolean, transaction?: SqlTransaction): Promise<WorkFolder | null> {
    if (!Object.isNull(conversation.attachedFolder) || Object.isNull(conversation.projectId))
      return this.unprojectedFolderAsync(conversation, prepare, transaction);
    return this.findProjectFolderAsync(conversation.projectId, transaction);
  }

  private async unprojectedFolderAsync(conversation: Conversation, prepare: boolean, transaction?: SqlTransaction): Promise<WorkFolder> {
    const folders = this.context.chatFolders;
    if (!Object.isNull(conversation.attachedFolder))
      return WorkFolder.attached(conversation.attachedFolder);
    const organizationId = conversation.organizationChat?.organizationId ?? conversation.place?.organizationId ?? null;
    const folder = Object.isNull(organizationId) ? null : (await this.organization.findAsync(organizationId, transaction))?.folder ?? null;
    if (!Object.isNull(folder))
      return WorkFolder.attached(folder);
    return new WorkFolder(conversation.id, prepare ? folders.prepare(conversation.id) : folders.pathOf(conversation.id));
  }

  private async findProjectFolderAsync(projectId: string, transaction?: SqlTransaction): Promise<WorkFolder | null> {
    const project = await this.projects.findAsync(projectId, transaction);
    return Object.isNull(project) ? null : new WorkFolder(project.id, project.rootPath);
  }
}
