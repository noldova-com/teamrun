/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DialogRef } from "@angular/cdk/dialog";
import { CdkDrag, type CdkDragDrop, CdkDragHandle, type CdkDragMove, CdkDropList, moveItemInArray } from "@angular/cdk/drag-drop";
import { CdkScrollable } from "@angular/cdk/scrolling";
import { NgTemplateOutlet } from "@angular/common";
import { ChangeDetectorRef, Component, DestroyRef, ElementRef, Injector, type Signal, type WritableSignal, computed, inject, signal, viewChildren } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { Chat, type ChatMember, MethodName, OrganizationChat, OrganizationParent, type Project, type Teammate } from "@noldova/teamrun.protocol";
import {
  AnnouncementPoliteness,
  Announcer,
  ContextMenuTriggerDirective,
  DialogService,
  IconButtonComponent,
  MenuComponent,
  MenuItemComponent,
  MenuSeparatorComponent,
  MenuTriggerDirective,
  OverlaySide,
  SectionHeaderActionDirective,
  SectionHeaderComponent,
  TooltipDirective
} from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { ProjectsGroup } from "../../enums/projects-group";
import { TeammateStatus } from "../../enums/teammate-status";
import type { IOrganizationRows } from "../../interfaces/i-organization-rows";
import type { AccountMoveRow } from "../../models/account-move-row";
import { ConfirmRequest } from "../../models/confirm-request";
import { KeepShortcut } from "../../models/keep-shortcut";
import { OrganizationExplorer } from "../../models/organization-explorer";
import type { OrganizationExplorerDepartment } from "../../models/organization-explorer-department";
import { OrganizationExplorerRow } from "../../models/organization-explorer-row";
import type { OrganizationPlaceChoice } from "../../models/organization-place-choice";
import { OrganizationRowDrop } from "../../models/organization-row-drop";
import { SecondClick } from "../../models/second-click";
import { TreeFocus } from "../../models/tree-focus";
import { AccountMoves } from "../../services/account-moves";
import { BrowserAvailability } from "../../services/browser-availability";
import { ChatArchiving } from "../../services/chat-archiving";
import { ChatPlacement } from "../../services/chat-placement";
import { ChatRemoval } from "../../services/chat-removal";
import { ChatStoreService } from "../../services/chat-store.service";
import { CommandTargetsService } from "../../services/command-targets.service";
import { ConversationActions } from "../../services/conversation-actions";
import { NeedsYouService } from "../../services/needs-you.service";
import { OrganizationActions } from "../../services/organization-actions";
import { OrganizationCatalog } from "../../services/organization-catalog";
import { OrganizationRowDrag } from "../../services/organization-row-drag";
import { PersonFlagStoreService } from "../../services/person-flag-store.service";
import { ProjectsLayoutService } from "../../services/projects-layout.service";
import { TeammateStatusStoreService } from "../../services/teammate-status-store.service";
import { TimeFormatService } from "../../services/time-format.service";
import { UsageFormatterService } from "../../services/usage-formatter.service";
import { ChatPullRequestIconsComponent } from "../chat-pull-request-icons/chat-pull-request-icons.component";
import { ConfirmDialogComponent } from "../confirm-dialog/confirm-dialog.component";
import { ContextMenuOpenedDirective } from "../context-menu-opened.directive";
import { OrganizationTypeIconComponent } from "../organization-type-icon/organization-type-icon.component";
import { RenameDialogComponent } from "../rename-dialog/rename-dialog.component";
import { TeammateStatusComponent } from "../teammate-status/teammate-status.component";
import { RowMenuOpenDirective } from "./row-menu-open.directive";
import { TreeItemDirective } from "./tree-item.directive";

@Component({
  selector: "nol-teamrun-projects-view",
  imports: [CdkDrag, CdkDragHandle, CdkDropList, CdkScrollable, ChatPullRequestIconsComponent, ContextMenuOpenedDirective, ContextMenuTriggerDirective,
    IconButtonComponent, MenuComponent, MenuItemComponent, MenuSeparatorComponent, MenuTriggerDirective, NgTemplateOutlet, OrganizationTypeIconComponent,
    RowMenuOpenDirective, SectionHeaderActionDirective, SectionHeaderComponent, TeammateStatusComponent, TooltipDirective, TreeItemDirective],
  providers: [ChatStoreService.provider, NeedsYouService.provider, ProjectsLayoutService.provider],
  templateUrl: "./projects-view.component.html",
  styleUrl: "./projects-view.component.css"
})
export class ProjectsViewComponent {
  protected readonly resources: typeof Resources = Resources;
  protected readonly workingStatus: TeammateStatus = TeammateStatus.Working;
  protected readonly forYouStatus: TeammateStatus = TeammateStatus.ForYou;
  protected readonly beside: OverlaySide = OverlaySide.end;
  protected readonly store: ChatStoreService = inject(ChatStoreService);
  protected readonly needs: NeedsYouService = inject(NeedsYouService);
  protected readonly layout: ProjectsLayoutService = inject(ProjectsLayoutService);
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly flags: PersonFlagStoreService = PersonFlagStoreService.of(this.context);
  private readonly statuses: TeammateStatusStoreService = TeammateStatusStoreService.of(this.context);
  private readonly dialogs: DialogService = inject(DialogService);
  protected readonly placement: ChatPlacement = new ChatPlacement(this.context, this.store, this.dialogs);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly archiving: ChatArchiving = new ChatArchiving(this.context, this.store, this.dialogs, this.times);
  protected readonly hasArchivedNews: Signal<boolean> = computed(() => this.store.archivedConversations().some(t => t.archive?.hasNews === true));
  protected readonly accountMoves: AccountMoves = new AccountMoves(this.store, inject(UsageFormatterService));
  protected readonly menuMembers: WritableSignal<readonly ChatMember[]> = signal([]);
  private readonly unfoldedProjects: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly announcer: Announcer = inject(Announcer);
  private readonly injector: Injector = inject(Injector);
  private readonly host: ElementRef<HTMLElement> = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly changes: ChangeDetectorRef = inject(ChangeDetectorRef);
  private pressedTop: number = 0;
  private menuChat: Chat | null = null;
  private readonly treeItems: Signal<readonly TreeItemDirective[]> = viewChildren(TreeItemDirective);

  protected readonly pinsTree: TreeFocus = new TreeFocus(this.treeItems, this.store.shownConversationId, this.injector);
  protected readonly projectsTree: TreeFocus = new TreeFocus(this.treeItems, this.store.shownConversationId, this.injector);
  protected readonly chatsTree: TreeFocus = new TreeFocus(this.treeItems, this.store.shownConversationId, this.injector);
  protected readonly organizationsTree: TreeFocus = new TreeFocus(this.treeItems, this.store.shownConversationId, this.injector);
  private readonly rowDrag: OrganizationRowDrag = new OrganizationRowDrag(() => this.treeItems().filter(t => t.owner() === this.organizationsTree), () => this.organizations());
  protected readonly moveShortcuts: string = navigator.platform.startsWith(Resources.macPlatformPrefix) ? Resources.macTreeMoveShortcuts : Resources.treeMoveShortcuts;
  protected readonly groups: typeof ProjectsGroup = ProjectsGroup;
  protected readonly teammateShortcuts: string = `${this.moveShortcuts} ${KeepShortcut.current()}`;
  protected readonly rowShortcuts: string = `${this.teammateShortcuts} ${Resources.renameKey}`;

  protected readonly pinnedConversations: Signal<readonly Chat[]> = computed(() =>
    this.layout.pinnedConversations().map(t => this.store.conversation(t)).filter((t): t is Chat => !Object.isNull(t) && this.isListed(t)));

  protected readonly orderedProjects: Signal<readonly Project[]> = computed(() => this.layout.ordered(this.store.projects()));

  protected readonly listIds: Signal<string[]> = computed(() => this.orderedProjects().map(t => this.listIdOf(t.id)));

  protected readonly areChatsUnfolded: WritableSignal<boolean> = signal(false);

  protected readonly canOpenBrowser: Signal<boolean> = computed(() => BrowserAvailability.isActive(this.context));

  protected readonly chats: Signal<readonly Chat[]> = computed(() => this.orderedConversationsOf(null));

  private readonly catalog: OrganizationCatalog = OrganizationCatalog.of(this.context);
  protected readonly organizations: Signal<readonly OrganizationExplorer[]> = computed(() =>
    this.catalog.organizations().map(t => OrganizationExplorer.of(t, this.store.teammates(), this.layout.layout())));

  private readonly organizationChats: Signal<ReadonlyMap<string, Chat>> = computed(() => {
    const chats = new Map<string, Chat>();
    for (const projectId of [null, ...this.store.projects().map(t => t.id)])
      for (const chat of this.store.newestConversationsOf(projectId))
        if (!Object.isNull(chat.organizationChat))
          chats.set(Resources.formatOrganizationChatKey(chat.organizationChat.organizationId, chat.organizationChat.teammateId), chat);
    return chats;
  });

  private readonly placedChats: Signal<ReadonlyMap<string, readonly Chat[]>> = computed(() => {
    const chats = new Map<string, Chat[]>();
    for (const organization of this.catalog.organizations())
      for (const chat of this.store.placedChats(organization.id)) {
        const key = ProjectsViewComponent.placeKeyOf(organization.id, chat.place.parent);
        chats.set(key, [...chats.get(key) ?? [], chat]);
      }
    return chats;
  });

  protected readonly shownChats: Signal<readonly Chat[]> = computed(() =>
    this.areChatsUnfolded() ? this.chats() : this.chats().slice(0, Resources.projectConversationCount));

  public constructor() {
    inject(DestroyRef).onDestroy(CommandTargetsService.of(this.context).provideRowMover(() => this.focusedRow()?.treeMovable() === true,
      t => this.focusedRow()?.moved.emit(t)));
  }

  protected open(conversation: Chat, preview: boolean = true): void {
    this.store.leaveOrganization();
    ConversationActions.open(this.context, this.store, conversation, preview);
    if (conversation.id === this.store.shownConversationId())
      void this.store.selectConversation(conversation.id);
  }

  protected click(conversation: Chat): void {
    SecondClick.watch(document, () => this.keepOpen(conversation));
    this.open(conversation);
  }

  protected chatsUnderDepartment(organizationId: string, departmentId: string): readonly Chat[] {
    return this.placedChats().get(ProjectsViewComponent.placeKeyOf(organizationId, OrganizationParent.department(departmentId))) ?? [];
  }

  protected chatsUnderTeammate(organizationId: string, teammateId: string): readonly Chat[] {
    return this.placedChats().get(ProjectsViewComponent.placeKeyOf(organizationId, OrganizationParent.teammate(teammateId))) ?? [];
  }

  protected chatIdsUnderTeammate(organizationId: string, teammateId: string): readonly string[] {
    return this.chatsUnderTeammate(organizationId, teammateId).map(t => t.id);
  }

  protected chatOf(organizationId: string, teammate: Teammate): Chat | null {
    return this.organizationChats().get(Resources.formatOrganizationChatKey(organizationId, teammate.id)) ?? null;
  }

  protected openTeammate(organizationId: string, teammate: Teammate): Promise<void> {
    return this.withOrganizationChat(organizationId, teammate, t => this.open(t));
  }

  protected clickTeammate(organizationId: string, teammate: Teammate): Promise<void> {
    SecondClick.watch(document, () => void this.keepTeammate(organizationId, teammate));
    return this.openTeammate(organizationId, teammate);
  }

  protected keepTeammate(organizationId: string, teammate: Teammate): Promise<void> {
    return this.withOrganizationChat(organizationId, teammate, t => this.keepOpen(t));
  }

  protected placeOf(organizationId: string, teammate: Teammate): string | null {
    const chat = this.chatOf(organizationId, teammate);
    const project = this.store.projects().find(t => t.id === chat?.projectId);
    return chat?.attachedFolder ?? project?.rootPath ?? this.organizations().find(t => t.id === organizationId)?.folder ?? null;
  }

  protected teammateProjectOf(organizationId: string, teammate: Teammate): string | null {
    return this.chatOf(organizationId, teammate)?.projectId ?? null;
  }

  protected teammateFolderOf(organizationId: string, teammate: Teammate): string | null {
    return this.chatOf(organizationId, teammate)?.attachedFolder ?? null;
  }

  protected teammateProjectsOf(organizationId: string, teammate: Teammate): readonly Project[] {
    const chat = this.chatOf(organizationId, teammate);
    return Object.isNull(chat) ? this.orderedProjects() : this.otherProjectsOf(chat);
  }

  protected moveTeammateToProject(organizationId: string, teammate: Teammate, project: Project): Promise<void> {
    return this.withOrganizationChat(organizationId, teammate, t => this.placement.moveToProject(t, project));
  }

  protected moveTeammateToFolder(organizationId: string, teammate: Teammate): Promise<void> {
    return this.withOrganizationChat(organizationId, teammate, t => this.placement.moveToFolder(t));
  }

  protected attachTeammateFolder(organizationId: string, teammate: Teammate): Promise<void> {
    return this.withOrganizationChat(organizationId, teammate, t => this.placement.attachFolder(t));
  }

  protected detachTeammateFolder(organizationId: string, teammate: Teammate): Promise<void> {
    return this.withOrganizationChat(organizationId, teammate, t => this.placement.detachFolder(t));
  }

  protected isFlagged(chatId: string): boolean {
    return this.flags.ofChat(chatId).length > 0;
  }

  protected hasFlag(teammateId: string): boolean {
    return this.flags.ofTeammate(teammateId).length > 0;
  }

  protected explorerRowOf(parent: IOrganizationRows, item: Teammate | OrganizationExplorerDepartment): OrganizationExplorerRow {
    return OrganizationExplorerRow.of(parent, item);
  }

  protected foldedStatusOf(organizationId: string, department: OrganizationExplorerDepartment): TeammateStatus | null {
    const statuses = new Set(department.everyTeammate.map(t => this.statuses.statusOf(t.id)()));
    const chats = [...department.everyDepartmentId.flatMap(t => this.chatsUnderDepartment(organizationId, t)),
      ...department.everyTeammate.flatMap(t => this.chatsUnderTeammate(organizationId, t.id))];
    if (statuses.has(TeammateStatus.WaitingForYou) || chats.some(t => this.store.isAwaitingApproval(t.id)))
      return TeammateStatus.WaitingForYou;
    if (statuses.has(TeammateStatus.ForYou) || chats.some(t => this.isFlagged(t.id)))
      return TeammateStatus.ForYou;
    return statuses.has(TeammateStatus.Working) || chats.some(t => this.store.isWorking(t.id)) ? TeammateStatus.Working : null;
  }

  protected isForYou(teammateId: string): boolean {
    return this.statuses.statusOf(teammateId)() === TeammateStatus.ForYou;
  }

  protected showFlagOf(teammateId: string, preview: boolean = true): Promise<void> {
    return ConversationActions.showNewestFlagAsync(this.context, this.store, this.flags.ofTeammate(teammateId), preview);
  }

  protected clickFlagOf(teammateId: string): Promise<void> {
    SecondClick.watch(document, () => void this.showFlagOf(teammateId, false));
    return this.showFlagOf(teammateId);
  }

  protected showFlagIn(chatId: string, preview: boolean = true): Promise<void> {
    return ConversationActions.showNewestFlagAsync(this.context, this.store, this.flags.ofChat(chatId), preview);
  }

  protected clickFlagIn(chatId: string): Promise<void> {
    SecondClick.watch(document, () => void this.showFlagIn(chatId, false));
    return this.showFlagIn(chatId);
  }

  protected isChatMarked(organizationId: string, teammate: Teammate): boolean {
    const chat = this.chatOf(organizationId, teammate);
    return !Object.isNull(chat) && chat.id === this.store.markedConversationId();
  }

  protected isOrganizationMarked(organizationId: string): boolean {
    return this.store.organizationInView() === organizationId;
  }

  protected openOrganization(organization: OrganizationExplorer): void {
    this.context.openDocument(Resources.organizationDocumentName, organization.id, organization.name);
    this.store.showOrganization(organization.id, true);
  }

  protected chooseOrganization(organization: OrganizationExplorer): void {
    this.layout.toggleProject(organization.key);
    this.openOrganization(organization);
  }

  protected createOrganization(): void {
    const dialog = this.dialogs.open(RenameDialogComponent, ".nol-teamrun-rename-title");
    dialog.componentRef?.setInput("initialTitle", String.empty);
    dialog.componentRef?.setInput("heading", Resources.newOrganizationTitle);
    dialog.componentRef?.setInput("fieldLabel", Resources.organizationNameFieldLabel);
    dialog.componentRef?.setInput("creates", true);
    dialog.componentRef?.setInput("maxLength", Resources.organizationNameMaxLength);
    dialog.componentRef?.setInput("oneLine", true);
    dialog.componentInstance?.answered.subscribe(name => {
      dialog.close();
      if (!Object.isNull(name))
        void OrganizationActions.create(this.context, name);
    });
  }

  protected renameOrganization(organization: OrganizationExplorer): void {
    const dialog = this.dialogs.open(RenameDialogComponent, ".nol-teamrun-rename-title");
    dialog.componentRef?.setInput("initialTitle", organization.name);
    dialog.componentRef?.setInput("heading", Resources.renameOrganizationTitle);
    dialog.componentRef?.setInput("fieldLabel", Resources.organizationNameFieldLabel);
    dialog.componentRef?.setInput("maxLength", Resources.organizationNameMaxLength);
    dialog.componentRef?.setInput("oneLine", true);
    dialog.componentInstance?.answered.subscribe(name => {
      dialog.close();
      if (!Object.isNull(name))
        void OrganizationActions.rename(this.context, organization.id, name);
    });
  }

  protected async chooseOrganizationFolder(organization: OrganizationExplorer): Promise<void> {
    const folder = await this.context.chooseFolderAsync();
    if (!Object.isNull(folder))
      await OrganizationActions.setFolder(this.context, organization.id, folder);
  }

  protected clearOrganizationFolder(organization: OrganizationExplorer): Promise<void> {
    return OrganizationActions.setFolder(this.context, organization.id, null);
  }

  protected removeOrganization(organization: OrganizationExplorer): void {
    this.confirm(new ConfirmRequest(Resources.deleteOrganizationTitle, Resources.formatDeleteOrganizationText(organization.name), Resources.organizationDeleteLabel, null, true),
      () => OrganizationActions.remove(this.context, organization.id));
  }

  private async withOrganizationChat(organizationId: string, teammate: Teammate, use: (chat: Chat) => void | Promise<void>): Promise<void> {
    const known = this.chatOf(organizationId, teammate);
    if (!Object.isNull(known)) {
      await use(known);
      return;
    }
    let chat: Chat;
    try {
      chat = Chat.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.OrganizationChatOpen),
        new OrganizationChat(organizationId, teammate.id).toJson()));
    }
    catch (error) {
      this.context.log(Resources.formatOrganizationChatNotOpened(String(error)));
      return;
    }
    await use(chat);
  }

  protected isMarked(projectId: string): boolean {
    return Object.isNull(this.store.markedConversationId()) && Object.isNull(this.store.organizationInView()) && !this.store.isTodayMarked() &&
      projectId === this.store.selectedProjectId();
  }

  protected keepOpen(conversation: Chat): void {
    this.open(conversation, false);
  }

  protected async startConversation(projectId: string | null): Promise<void> {
    await ConversationActions.start(this.context, this.store, projectId);
  }

  protected openProject(): Promise<void> {
    return ConversationActions.openProject(this.context, this.store);
  }

  protected openBrowser(): Promise<void> {
    return this.store.openBrowser();
  }

  protected isPinned(conversationId: string): boolean {
    return this.layout.layout().isPinned(conversationId);
  }

  protected isGroupOpen(group: ProjectsGroup): boolean {
    return !this.layout.layout().isGroupCollapsed(group);
  }

  protected openGroup(group: ProjectsGroup, open: boolean): void {
    this.layout.collapseGroup(group, !open);
  }

  protected isCollapsed(projectId: string): boolean {
    return this.layout.layout().isProjectCollapsed(projectId);
  }

  protected listIdOf(projectId: string): string {
    return `${Resources.conversationListIdPrefix}${projectId}`;
  }

  protected shownConversationsOf(projectId: string): readonly Chat[] {
    const all = this.orderedConversationsOf(projectId);
    return this.unfoldedProjects().has(projectId) ? all : all.slice(0, Resources.projectConversationCount);
  }

  protected hiddenCountOf(projectId: string): number {
    return this.orderedConversationsOf(projectId).length - this.shownConversationsOf(projectId).length;
  }

  protected showAll(projectId: string): void {
    const shown = this.shownConversationsOf(projectId).length;
    this.unfold(projectId);
    this.projectsTree.focusLater(this.orderedConversationsOf(projectId)[shown]?.id);
  }

  protected showAllChats(): void {
    const shown = this.shownChats().length;
    this.areChatsUnfolded.set(true);
    this.chatsTree.focusLater(this.chats()[shown]?.id);
  }

  protected moveOrganization(organization: OrganizationExplorer, step: number): void {
    this.moveRow(this.organizationsTree, organization.key, organization.name, this.organizations().map(t => t.key), step,
      keys => void this.catalog.moveAsync(organization.id, keys.indexOf(organization.key)));
  }

  protected moveDepartment(organization: OrganizationExplorer, parent: IOrganizationRows, department: OrganizationExplorerDepartment, step: number): void {
    this.moveRow(this.organizationsTree, department.id, department.name, parent.departments.map(t => t.id), step,
      ids => this.arrange(organization, this.explorerRowOf(parent, department), ids));
  }

  protected moveTeammate(organization: OrganizationExplorer, parent: IOrganizationRows, teammate: Teammate, step: number): void {
    const row = this.explorerRowOf(parent, teammate);
    this.moveRow(this.organizationsTree, teammate.id, teammate.name, parent.teammates.map(t => t.id), step, ids => this.arrange(organization, row, ids), row.key);
  }

  protected moveProject(project: Project, step: number): void {
    this.moveRow(this.projectsTree, project.id, project.name, this.orderedProjects().map(t => t.id), step, ids => this.layout.orderProjects(ids));
  }

  protected moveConversation(conversation: Chat, tree: TreeFocus, projectId: string | null, step: number): void {
    if (tree === this.chatsTree)
      this.moveRow(tree, conversation.id, conversation.title, this.chats().map(t => t.id), step, ids => {
        this.layout.orderConversations(Resources.chatsOrderKey, ids);
        if (ids.indexOf(conversation.id) >= Resources.projectConversationCount)
          this.areChatsUnfolded.set(true);
      });
    else if (Object.isNull(projectId))
      this.moveRow(tree, conversation.id, conversation.title, this.pinnedConversations().map(t => t.id), step, ids => this.layout.orderPins(ids));
    else
      this.moveRow(tree, conversation.id, conversation.title, this.orderedConversationsOf(projectId).map(t => t.id), step, ids => {
        this.layout.orderConversations(projectId, ids);
        if (ids.indexOf(conversation.id) >= Resources.projectConversationCount)
          this.unfold(projectId);
      });
  }

  protected tooltipOf(conversation: Chat): string {
    if (!Object.isNull(conversation.attachedFolder) && this.store.isAttachedFolderMissing(conversation))
      return Resources.formatProjectFolderMissing(conversation.attachedFolder);
    const place = Object.isNull(conversation.attachedFolder) ? ConversationActions.breadcrumbOf(this.store, conversation.projectId, null)
      : [Resources.chatsTitle, conversation.attachedFolder];
    return [...place, this.times.dateTime(conversation.updatedAt)].join(Resources.titleSeparator);
  }

  protected keepScroll(menu: HTMLElement): void {
    this.pressedTop = menu.scrollTop;
  }

  protected holdRows(menu: HTMLElement): void {
    menu.scrollTop = this.pressedTop;
    this.changes.detach();
  }

  protected releaseRows(): void {
    this.changes.reattach();
  }

  protected dropPin(event: CdkDragDrop<unknown, unknown, string>): void {
    if (ProjectsViewComponent.isMoved(event))
      this.layout.orderPins(ProjectsViewComponent.arranged(event, this.pinnedConversations()));
  }

  protected dropOrganization(event: CdkDragDrop<unknown, unknown, string>): void {
    if (ProjectsViewComponent.isMoved(event))
      void this.catalog.moveAsync(event.item.data, ProjectsViewComponent.arranged(event, this.organizations()).indexOf(event.item.data));
  }

  protected holdRow(menu: HTMLElement): void {
    this.holdRows(menu);
    this.rowDrag.start(menu);
  }

  protected aimRow(menu: HTMLElement, organization: OrganizationExplorer, row: OrganizationExplorerRow, event: CdkDragMove): void {
    this.rowDrag.aim(menu, organization.id, row.node, event.event);
  }

  protected dropRow(menu: HTMLElement): void {
    const drop = this.rowDrag.end(menu);
    if (Object.isNull(drop))
      return;
    for (const preview of document.querySelectorAll(Resources.dragPreviewSelector))
      preview.classList.add(Resources.droppedPreviewClass);
    this.placeRow(drop);
  }

  protected moveToUnit(organization: OrganizationExplorer, row: OrganizationExplorerRow, choice: OrganizationPlaceChoice): void {
    const container = organization.rowsUnder(choice.parent);
    this.placeRow(OrganizationRowDrop.into(organization, row, container));
    this.announceMove(Resources.formatRowMovedInto(row.name, container.name));
    this.organizationsTree.focusLater(row.keyIn(container));
  }

  protected dropProject(event: CdkDragDrop<unknown, unknown, string>): void {
    if (ProjectsViewComponent.isMoved(event))
      this.layout.orderProjects(ProjectsViewComponent.arranged(event, this.orderedProjects()));
  }

  protected dropChat(event: CdkDragDrop<unknown, unknown, string>): void {
    if (ProjectsViewComponent.isMoved(event))
      this.layout.orderConversations(Resources.chatsOrderKey, ProjectsViewComponent.arranged(event, this.chats()));
  }

  protected async dropConversation(event: CdkDragDrop<string, string, string>): Promise<void> {
    const conversationId = event.item.data;
    const from = event.previousContainer.data;
    const to = event.container.data;
    const arranged = ProjectsViewComponent.arranged(event, this.orderedConversationsOf(to));
    if (from === to) {
      if (ProjectsViewComponent.isMoved(event))
        this.layout.orderConversations(to, arranged);
      return;
    }
    const fromOrder = this.layout.layout().conversationOrderOf(from);
    const toOrder = this.layout.layout().conversationOrderOf(to);
    this.layout.orderConversations(to, arranged);
    this.layout.orderConversations(from, this.orderedConversationsOf(from).map(t => t.id).filter(t => t !== conversationId));
    if (await this.store.moveConversation(conversationId, to))
      return;
    this.layout.orderConversations(from, fromOrder);
    this.layout.orderConversations(to, toOrder);
  }

  protected rename(conversation: Chat, tree: TreeFocus): void {
    const dialog = this.dialogs.open(RenameDialogComponent, ".nol-teamrun-rename-title");
    dialog.componentRef?.setInput("initialTitle", conversation.title);
    dialog.componentInstance?.answered.subscribe(title => {
      dialog.close();
      const left = document.activeElement;
      if (!Object.isNull(title))
        void this.store.renameConversation(conversation.id, title).then(() => tree.keepFocusLater(conversation.id, left));
    });
  }

  protected async archive(conversation: Chat, tree: TreeFocus): Promise<void> {
    const neighbour = tree.neighbourOf(conversation.id);
    if (await this.archiving.archiveAsync(conversation))
      this.focusAfter(tree, neighbour);
  }

  private focusAfter(tree: TreeFocus, neighbour: string | undefined): void {
    tree.focusIfLostLater(neighbour, () => this.host.nativeElement.querySelector<HTMLElement>(".nol-teamrun-action:not(.nol-teamrun-today)"));
  }

  protected openToday(): void {
    this.store.leaveOrganization();
    ConversationActions.openToday(this.context);
  }

  protected openArchive(): void {
    this.store.leaveOrganization();
    ConversationActions.openArchive(this.context);
  }

  protected async remove(conversation: Chat, tree: TreeFocus): Promise<void> {
    const request = await ChatRemoval.requestAsync(this.store, conversation);
    if (Object.isNull(request))
      return;
    const dialog = this.confirm(request, async () => {
      const neighbour = tree.neighbourOf(conversation.id);
      await this.store.deleteConversation(conversation.id);
      this.focusAfter(tree, neighbour);
    });
    dialog.componentInstance?.other.subscribe(() => {
      dialog.close();
      void this.placement.moveToFolder(conversation);
    });
  }

  protected accountRowsIn(conversation: Chat): readonly AccountMoveRow[] {
    return this.accountMoves.rowsIn(this.menuMembers().filter(t => t.chatId === conversation.id));
  }

  protected readMembersOf(conversation: Chat | null): void {
    this.menuMembers.set([]);
    this.menuChat = conversation;
    if (!Object.isNull(conversation))
      void this.store.readChatMembers(conversation.id).then(t => {
        if (this.menuChat === conversation)
          this.menuMembers.set(t);
      });
  }

  protected otherProjectsOf(conversation: Chat): readonly Project[] {
    return this.orderedProjects().filter(t => t.id !== conversation.projectId);
  }

  protected forget(project: Project): void {
    const dialog = this.confirm(ProjectsViewComponent.forgetRequest(project.name, null), () => this.store.forgetProject(project.id));
    void this.countCheckpointsAsync(dialog, project);
  }

  private async countCheckpointsAsync(dialog: DialogRef<unknown, ConfirmDialogComponent>, project: Project): Promise<void> {
    let open = true;
    dialog.closed.subscribe(() => {
      open = false;
    });
    const checkpoints = await this.store.countProjectCheckpointsAsync(project.id);
    if (open && !Object.isNull(checkpoints))
      dialog.componentRef?.setInput("request", ProjectsViewComponent.forgetRequest(project.name, checkpoints));
  }

  private placeRow(drop: OrganizationRowDrop): void {
    const { organization, row, container, placed } = drop;
    if (!drop.isMove) {
      this.arrange(organization, row, placed);
      return;
    }
    this.layout.orderOrganizationRows(row.orderKeyIn(container), placed);
    for (const folded of organization.pathTo(container).filter(t => this.isCollapsed(t.key)))
      this.layout.toggleProject(folded.key);
    void this.saveRowAsync(organization, row, organization.orderIn(container.parent, row, placed), container.parent);
  }

  private confirm(request: ConfirmRequest, action: () => Promise<void>): DialogRef<unknown, ConfirmDialogComponent> {
    const dialog = this.dialogs.open(ConfirmDialogComponent, ".nol-teamrun-cancel");
    dialog.componentRef?.setInput("request", request);
    dialog.componentInstance?.answered.subscribe(confirmed => {
      dialog.close();
      if (confirmed)
        void action();
    });
    return dialog;
  }

  private unfold(projectId: string): void {
    this.unfoldedProjects.update(t => new Set(t).add(projectId));
  }

  private focusedRow(): TreeItemDirective | undefined {
    return this.treeItems().find(t => t.element === document.activeElement);
  }

  private static forgetRequest(name: string, checkpoints: number | null): ConfirmRequest {
    return new ConfirmRequest(Resources.forgetTitle, Resources.formatForgetText(name, checkpoints), Resources.forgetConfirmLabel, null, true);
  }

  private static isMoved<T>(event: CdkDragDrop<T, T, string>): boolean {
    return event.previousIndex !== event.currentIndex;
  }

  private static arranged<T>(event: CdkDragDrop<T, T, string>, listed: readonly (Chat | OrganizationExplorer | Project)[]): string[] {
    const ids = listed.map(t => t.id);
    const placed = ProjectsViewComponent.placed(event.container.getSortedItems().map(t => String(t.data)), event.item.data, event.currentIndex)
      .filter(t => t === event.item.data || ids.includes(t));
    const first = ids.findIndex(t => placed.includes(t));
    return [...ids.filter((_, i) => i < first), ...placed, ...ids.filter((t, i) => i > first && !placed.includes(t))];
  }

  private static placed(ids: readonly string[], id: string, index: number): string[] {
    const placed = ids.filter(t => t !== id);
    placed.splice(index, 0, id);
    return placed;
  }

  private arrange(organization: OrganizationExplorer, row: OrganizationExplorerRow, placed: readonly string[]): void {
    const nodeOf = (id: string): OrganizationParent => row.nodeOf(id);
    const order = organization.siblingIndexOf(row.id, placed, nodeOf);
    this.layout.orderOrganizationRows(row.orderKeyIn(row.container), placed);
    if (order !== organization.siblingIndexOf(row.id, row.siblingsIn(row.container), nodeOf))
      void this.saveRowAsync(organization, row, order);
  }

  private saveRowAsync(organization: OrganizationExplorer, row: OrganizationExplorerRow, order: number, parent: OrganizationParent | null = null): Promise<void> {
    return row.isTeammate ? this.catalog.placeTeammateAsync(organization.id, row.id, order, parent) : this.catalog.moveDepartmentAsync(organization.id, row.id, order, parent);
  }

  private moveRow(tree: TreeFocus, id: string, label: string, ids: string[], step: number, order: (ids: string[]) => void, key: string = id): void {
    const from = ids.indexOf(id);
    const to = from + step;
    if (to < 0 || to >= ids.length) {
      this.announceMove(Resources.formatRowMoveRefused(label, step < 0));
      return;
    }
    moveItemInArray(ids, from, to);
    order(ids);
    this.announceMove(Resources.formatRowMoved(label, to + 1, ids.length));
    tree.focusLater(key);
  }

  private announceMove(message: string): void {
    this.announcer.announce(message, AnnouncementPoliteness.Polite, { group: Resources.treeMoveGroup });
  }

  private static placeKeyOf(organizationId: string, parent: OrganizationParent): string {
    return [organizationId, parent.kind, parent.id].join(Resources.imageKeySeparator);
  }

  private isListed(conversation: Chat): boolean {
    return !conversation.isArchived && Object.isNull(conversation.place)
      && (Object.isNull(conversation.organizationChat) || this.hasLeft(conversation.organizationChat));
  }

  private hasLeft(chat: OrganizationChat): boolean {
    return this.catalog.listed()
      && !this.catalog.organizations().some(t => t.id === chat.organizationId && t.placements.some(u => u.teammateId === chat.teammateId));
  }

  private orderedConversationsOf(projectId: string | null): readonly Chat[] {
    const pinned = this.layout.pinnedConversations();
    const newest = this.store.newestConversationsOf(projectId).filter(t => !pinned.includes(t.id) && this.isListed(t));
    const order = this.layout.layout().conversationOrderOf(projectId ?? Resources.chatsOrderKey);
    const named = order.map(id => newest.find(t => t.id === id)).filter((t): t is Chat => !Object.isUndefined(t));
    return [...newest.filter(t => !order.includes(t.id)), ...named];
  }
}
