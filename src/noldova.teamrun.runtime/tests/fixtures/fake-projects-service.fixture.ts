/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FolderState, type IProjectsService, type ReachedFolder, ShareWalk } from "@noldova/teamrun.core";
import type { Project } from "@noldova/teamrun.protocol";

import type { ChangeServices } from "./change-services.fixture.js";

export class FakeProjectsService implements IProjectsService {
  private static readonly UNUSED: string = "The fake finds projects and checks folders and does nothing else.";
  private readonly services: ChangeServices;

  public constructor(services: ChangeServices) {
    this.services = services;
  }

  public findAsync(projectId: string): Promise<Project | null> {
    return Promise.resolve(this.services.projects.find(t => t.id === projectId) ?? null);
  }

  public checkFolderAsync(path: string, projectId: string | null): Promise<FolderState> {
    return Promise.resolve(this.check(`folder of ${String(projectId)}`, path));
  }

  public checkAttachedFolderAsync(path: string): Promise<FolderState> {
    return Promise.resolve(this.check("attached", path));
  }

  public async followFolderAsync(path: string, folders: readonly string[]): Promise<ReachedFolder | null> {
    if (this.services.silentFolders.includes(path))
      return null;
    return await new ShareWalk(t => {
      this.services.readLinks.push(t);
      return Promise.resolve(this.services.links.get(t) ?? null);
    }, t => Promise.resolve(this.services.drives.get(t) ?? null)).followAsync(path, folders);
  }

  public listProjectsAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProjectsService.UNUSED));
  }

  public listAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProjectsService.UNUSED));
  }

  public listAttachedFoldersAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProjectsService.UNUSED));
  }

  public checkLinkedFolderAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProjectsService.UNUSED));
  }

  public readLinkedFileAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProjectsService.UNUSED));
  }

  public readPictureAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProjectsService.UNUSED));
  }

  public readFileInTurnAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProjectsService.UNUSED));
  }

  public openAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProjectsService.UNUSED));
  }

  public forgetAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProjectsService.UNUSED));
  }

  public readLayoutAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProjectsService.UNUSED));
  }

  public saveLayoutAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProjectsService.UNUSED));
  }

  private check(kind: string, path: string): FolderState {
    this.services.checkedFolders.push(`${kind} ${path}`);
    return this.services.folderStates.get(path) ?? FolderState.Present;
  }
}
