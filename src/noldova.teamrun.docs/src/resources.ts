/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DocsGroup } from "./app/enums/docs-group";

export class Resources {
  public static readonly siteTitle: string = "TeamRun";
  public static readonly siteLink: string = "https://teamrun.noldova.dev/";
  public static readonly websiteLink: string = "https://teamrun.noldova.com/";
  public static readonly websiteLabel: string = "TeamRun website";
  public static readonly downloadLink: string = "https://teamrun.noldova.com/download/";
  public static readonly downloadLabel: string = "Download";
  public static readonly privacyLink: string = "/website-privacy";
  public static readonly privacyLabel: string = "Privacy";
  public static readonly repositoryLink: string = "https://github.com/noldova-com/teamrun";
  public static readonly repositoryLabel: string = "GitHub";
  public static readonly repositoryIcon: string = "/brand/github.svg";
  public static readonly xLink: string = "https://x.com/noldova";
  public static readonly xLabel: string = "X";
  public static readonly xIcon: string = "/brand/x.svg";
  public static readonly productWordmarkFile: string = "/brand/teamrun-wordmark-on-light.svg";
  public static readonly productWordmarkRatio: number = 1311.422 / 201.396;
  public static readonly productMarkFile: string = "/brand/teamrun-glyph-on-light.svg";
  public static readonly productMarkDarkFile: string = "/brand/teamrun-glyph-on-dark.svg";
  public static readonly homeLabel: string = "TeamRun home";
  public static readonly footerLine: string = "Less copying between agents.\nMore work done.";
  public static readonly footerFinePrint: string = "Product names and trademarks belong to their owners. TeamRun isn’t affiliated with or endorsed by them.";
  public static readonly documentationLabel: string = "Documentation";
  public static readonly productGroupLabel: string = "Product";
  public static readonly connectGroupLabel: string = "Connect";
  public static readonly versionPrefix: string = "v";
  public static readonly mainId: string = "nol-docs-main";
  public static readonly menuLabel: string = "Pages";
  public static readonly menuGroupLevel: number = 2;
  public static readonly menuGlyph: string = "toc";
  public static readonly onThisPageLabel: string = "On this page";
  public static readonly currentLocation: string = "location";
  public static readonly homeLink: string = "/";
  public static readonly homeTitle: string = "TeamRun";
  public static readonly homePath: string = "";
  public static readonly homeFile: string = "home";
  public static readonly gettingStartedTitle: string = "Getting started";
  public static readonly installTitle: string = "Install";
  public static readonly providersTitle: string = "Providers and sign-in";
  public static readonly providerFeaturesTitle: string = "What each provider can do";
  public static readonly acpAgentsTitle: string = "ACP agents";
  public static readonly chatsTitle: string = "Chats";
  public static readonly windowTitle: string = "Find your way around";
  public static readonly messagesTitle: string = "Write to your teammates";
  public static readonly permissionsTitle: string = "Permissions and plans";
  public static readonly approvingTitle: string = "Following and approving the work";
  public static readonly organizationTitle: string = "Organization";
  public static readonly organizationBuildTitle: string = "Build your organization";
  public static readonly organizationMessagesTitle: string = "Message your team";
  public static readonly teammatesTitle: string = "Teammates";
  public static readonly projectsTitle: string = "Projects and folders";
  public static readonly toolsTitle: string = "Tools teammates use";
  public static readonly terminalsTitle: string = "Terminals";
  public static readonly browserTitle: string = "Browser and pages";
  public static readonly gitTitle: string = "Git and GitHub";
  public static readonly mcpServersTitle: string = "MCP servers";
  public static readonly computerUseTitle: string = "Computer use";
  public static readonly outsideSessionsTitle: string = "Outside agents";
  public static readonly sustainTitle: string = "When usage runs out";
  public static readonly settingsTitle: string = "Settings";
  public static readonly shortcutsTitle: string = "Keyboard shortcuts";
  public static readonly commandLineTitle: string = "Command line";
  public static readonly privacyTitle: string = "Privacy and network";
  public static readonly websitePrivacyTitle: string = "Website privacy";
  public static readonly troubleshootingTitle: string = "Troubleshooting";
  public static readonly faqTitle: string = "FAQ";
  public static readonly changelogTitle: string = "Changelog";
  public static readonly searchGlyph: string = "search";
  public static readonly searchLabel: string = "Search the docs";
  public static readonly searchResultsLabel: string = "Search results";
  public static readonly searchEmpty: string = "No page matches.";
  public static readonly groupLabels: Readonly<Record<DocsGroup, string>> = {
    [DocsGroup.Start]: "Start",
    [DocsGroup.Chats]: "Working in chats",
    [DocsGroup.Organization]: "Organization",
    [DocsGroup.Tools]: "Tools",
    [DocsGroup.Providers]: "Providers",
    [DocsGroup.Reference]: "Reference"
  };
  public static readonly missingPage: string = "No Markdown file under src/pages is named";

  public static formatPageTitle(title: string): string {
    return `Noldova TeamRun — ${title === Resources.siteTitle ? "Docs" : title}`;
  }

  public static formatPageAddress(url: string): string {
    const path = url.replace(/[?#].*$/u, String.empty).replace(/^\/+|\/+$/gu, String.empty);
    return path === String.empty ? Resources.siteLink : `${Resources.siteLink}${path}/`;
  }

  public static formatVersion(version: string): string {
    return `${Resources.versionPrefix}${version}`;
  }

  public static formatMissingPage(file: string): string {
    return `${Resources.missingPage} ${file}.md.`;
  }
}
