/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import type { IOrganizationService } from "@noldova/teamrun.core";
import type { Department, NodeType, Organization } from "@noldova/teamrun.protocol";

export class FakeOrganizationService implements IOrganizationService {
  protected readonly organizations: readonly Organization[];

  public constructor(organizations: readonly Organization[]) {
    this.organizations = organizations;
  }

  public listAsync(): Promise<readonly Organization[]> {
    return Promise.resolve(this.organizations);
  }

  public findAsync(organizationId: string): Promise<Organization | null> {
    return Promise.resolve(this.organizations.find(t => t.id === organizationId) ?? null);
  }

  public createOrganizationAsync(): Promise<Organization> {
    return FakeOrganizationService.unused();
  }

  public updateOrganizationAsync(): Promise<Organization> {
    return FakeOrganizationService.unused();
  }

  public moveOrganizationAsync(): Promise<readonly string[]> {
    return FakeOrganizationService.unused();
  }

  public deleteOrganizationAsync(): Promise<void> {
    return FakeOrganizationService.unused();
  }

  public createAsync(): Promise<Department> {
    return FakeOrganizationService.unused();
  }

  public updateAsync(): Promise<Department> {
    return FakeOrganizationService.unused();
  }

  public moveAsync(): Promise<Department> {
    return FakeOrganizationService.unused();
  }

  public deleteAsync(): Promise<void> {
    return FakeOrganizationService.unused();
  }

  public setMemberAsync(): Promise<boolean> {
    return FakeOrganizationService.unused();
  }

  public createNodeTypeAsync(): Promise<NodeType> {
    return FakeOrganizationService.unused();
  }

  public updateNodeTypeAsync(): Promise<NodeType> {
    return FakeOrganizationService.unused();
  }

  public deleteNodeTypeAsync(): Promise<void> {
    return FakeOrganizationService.unused();
  }

  public placeAsync(): Promise<boolean> {
    return FakeOrganizationService.unused();
  }

  public readLayoutAsync(): Promise<JsonObject | null> {
    return FakeOrganizationService.unused();
  }

  public saveLayoutAsync(): Promise<JsonObject> {
    return FakeOrganizationService.unused();
  }

  public removeTeammateAsync(): Promise<readonly string[]> {
    return FakeOrganizationService.unused();
  }

  private static unused<T>(): Promise<T> {
    return Promise.reject(new Error("The fake reads organizations and changes none."));
  }
}
