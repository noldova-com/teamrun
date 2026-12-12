/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException } from "@noldova/desktop.window";
import { Department, EventName, MethodName, Organization, OrganizationIdParams, OrganizationParent, Resources as ProtocolResources, TeammatePlacement } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ListNotArrayException } from "../exceptions/list-not-array.exception";
import { EngineResync } from "./engine-resync";
import { OrganizationActions } from "./organization-actions";

export class OrganizationCatalog {
  private static readonly catalogs: WeakMap<IWindowPartContext, OrganizationCatalog> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly organizationsSignal: WritableSignal<readonly Organization[]> = signal([]);
  private readonly loadErrorSignal: WritableSignal<string | null> = signal(null);
  private readonly listedSignal: WritableSignal<boolean> = signal(false);
  private readonly subscriptions: readonly (() => void)[];
  private generation: number = 0;
  private changes: Map<string, Organization | null> = new Map();
  private loading: Promise<void> = Promise.resolve();
  private held: readonly string[] | null = null;

  public readonly organizations: Signal<readonly Organization[]> = this.organizationsSignal.asReadonly();
  public readonly loadError: Signal<string | null> = this.loadErrorSignal.asReadonly();
  public readonly listed: Signal<boolean> = this.listedSignal.asReadonly();

  public constructor(context: IWindowPartContext) {
    this.context = context;
    this.subscriptions = [
      context.onEvent(Resources.formatQualifiedName(EventName.OrganizationChanged), t => this.change(Organization.fromJson(t))),
      context.onEvent(Resources.formatQualifiedName(EventName.OrganizationRemoved), t => this.remove(OrganizationIdParams.fromJson(t).organizationId)),
      EngineResync.on(context, () => void this.reload())
    ];
    void this.reload();
  }

  public static of(context: IWindowPartContext): OrganizationCatalog {
    const found = OrganizationCatalog.catalogs.get(context);
    if (!Object.isUndefined(found))
      return found;
    const catalog = new OrganizationCatalog(context);
    OrganizationCatalog.catalogs.set(context, catalog);
    return catalog;
  }

  public static release(context: IWindowPartContext): void {
    OrganizationCatalog.catalogs.get(context)?.dispose();
    OrganizationCatalog.catalogs.delete(context);
  }

  public async firstAsync(): Promise<Organization | null> {
    for (let loading = this.loading; this.organizationsSignal().length === 0; loading = this.loading) {
      await loading;
      if (loading === this.loading)
        break;
    }
    return this.organizationsSignal().at(0) ?? null;
  }

  public async moveAsync(organizationId: string, order: number): Promise<void> {
    const held = this.organizationsSignal().map(t => t.id).filter(t => t !== organizationId);
    held.splice(order, 0, organizationId);
    this.held = held;
    this.set(this.organizationsSignal());
    await OrganizationActions.move(this.context, organizationId, order);
    await this.reload();
    if (this.held !== held)
      return;
    this.held = null;
    this.set(this.organizationsSignal());
  }

  public placeTeammateAsync(organizationId: string, teammateId: string, order: number): Promise<void> {
    return this.arrangeAsync(organizationId, OrganizationParent.teammate(teammateId), (organization, parent) => {
      const orders = OrganizationCatalog.ordersOf(organization.placementsUnder(parent).map(t => t.teammateId), teammateId, order);
      return organization.withTree(organization.departments,
        organization.placements.map(t => new TeammatePlacement(t.teammateId, t.parent, orders.get(t.teammateId) ?? t.order)));
    }, parent => OrganizationActions.placeTeammate(this.context, organizationId, teammateId, parent, order));
  }

  public moveDepartmentAsync(organizationId: string, departmentId: string, order: number): Promise<void> {
    return this.arrangeAsync(organizationId, OrganizationParent.department(departmentId), (organization, parent) => {
      const orders = OrganizationCatalog.ordersOf(organization.departmentsUnder(parent).map(t => t.id), departmentId, order);
      return organization.withTree(organization.departments.map(t =>
        new Department(t.id, t.name, t.typeId, t.parent, t.leaderId, orders.get(t.id) ?? t.order, t.createdAt, t.updatedAt, t.color)), organization.placements);
    }, parent => OrganizationActions.moveDepartment(this.context, organizationId, departmentId, parent, order));
  }

  public reload(): Promise<void> {
    this.loading = this.load();
    return this.loading;
  }

  private static ordersOf(ids: readonly string[], id: string, order: number): ReadonlyMap<string, number> {
    const placed = ids.filter(t => t !== id);
    placed.splice(order, 0, id);
    return new Map(placed.map((t, i) => [t, i]));
  }

  private async arrangeAsync(organizationId: string, node: OrganizationParent, arranged: (organization: Organization, parent: OrganizationParent) => Organization,
    send: (parent: OrganizationParent) => Promise<void>): Promise<void> {
    const organization = this.organizationsSignal().find(t => t.id === organizationId);
    const parent = organization?.parentOf(node) ?? null;
    if (Object.isUndefined(organization) || Object.isNull(parent))
      return;
    this.change(arranged(organization, parent));
    await send(parent);
    await this.reload();
  }

  private async load(): Promise<void> {
    const generation = ++this.generation;
    const changes = new Map<string, Organization | null>();
    this.changes = changes;
    try {
      const value = await this.context.requestAsync(Resources.formatQualifiedName(MethodName.OrganizationList), null);
      if (!Array.isArray(value))
        throw new ListNotArrayException(Resources.formatValueKind(value));
      const organizations = value.map(t => Organization.fromJson(t));
      if (generation === this.generation) {
        this.set([...organizations.filter(t => !changes.has(t.id)), ...[...changes.values()].flatMap(t => Object.isNull(t) ? [] : [t])]);
        this.listedSignal.set(true);
      }
    }
    catch (error) {
      if (!(error instanceof RuntimeRequestException || error instanceof ListNotArrayException || error instanceof JsonException || error instanceof ArgumentException))
        throw error;
      if (generation === this.generation)
        this.loadErrorSignal.set(error.message);
    }
  }

  private change(organization: Organization): void {
    this.changes.set(organization.id, organization);
    this.set([...this.organizationsSignal().filter(t => t.id !== organization.id), organization]);
  }

  private remove(organizationId: string): void {
    this.changes.set(organizationId, null);
    this.set(this.organizationsSignal().filter(t => t.id !== organizationId));
    this.context.closeDocument(Resources.organizationDocumentName, organizationId);
    if (organizationId === ProtocolResources.defaultOrganizationId)
      this.context.closeDocument(Resources.organizationDocumentName, Resources.organizationOldDocumentInstance);
  }

  private set(organizations: readonly Organization[]): void {
    const held = this.held;
    const placeOf = (organization: Organization): number => Object.isNull(held) || !held.includes(organization.id) ? Number.MAX_SAFE_INTEGER : held.indexOf(organization.id);
    this.organizationsSignal.set([...organizations].sort((a, b) => placeOf(a) - placeOf(b) || a.order - b.order || a.createdAt.localeCompare(b.createdAt)));
    this.loadErrorSignal.set(null);
  }

  private dispose(): void {
    this.generation++;
    for (const unsubscribe of this.subscriptions)
      unsubscribe();
  }
}
