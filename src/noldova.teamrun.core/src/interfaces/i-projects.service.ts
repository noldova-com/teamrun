/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import type { JsonObject } from "@noldova/context.json";
import type { AttachedFolderState, LinkedFile, Project, ProjectIdParams,
  ProjectListing, ProjectOpenParams, ProjectsLayoutSaveParams } from "@noldova/teamrun.protocol";

import type { FolderState } from "../enums/folder-state.js";
import type { PictureRead } from "../models/picture-read.js";
import type { ReachedFolder } from "../models/reached-folder.js";
import type { ReadProgress } from "../models/read-progress.js";

export interface IProjectsService {
  listProjectsAsync(transaction?: SqlTransaction): Promise<readonly Project[]>;
  listAsync(): Promise<readonly ProjectListing[]>;
  checkFolderAsync(path: string, projectId: string | null): Promise<FolderState>;
  listAttachedFoldersAsync(): Promise<readonly AttachedFolderState[]>;
  followFolderAsync(path: string, folders: readonly string[]): Promise<ReachedFolder | null>;
  checkAttachedFolderAsync(path: string): Promise<FolderState>;
  checkLinkedFolderAsync(path: string, within?: string | null): Promise<FolderState>;
  readLinkedFileAsync(path: string, within: string): Promise<LinkedFile | null>;
  readPictureAsync(path: string, within: string, stopping: AbortSignal): Promise<PictureRead>;
  readFileInTurnAsync<T extends object | null>(within: string, readAsync: (progress: ReadProgress) => Promise<T>,
    stopping: AbortSignal): Promise<T | undefined>;
  findAsync(projectId: string, transaction?: SqlTransaction): Promise<Project | null>;
  openAsync(params: ProjectOpenParams, transaction?: SqlTransaction): Promise<Project>;
  forgetAsync(params: ProjectIdParams, transaction?: SqlTransaction): Promise<readonly string[]>;
  readLayoutAsync(transaction?: SqlTransaction): Promise<JsonObject | null>;
  saveLayoutAsync(params: ProjectsLayoutSaveParams): Promise<JsonObject>;
}
