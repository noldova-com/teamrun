# Organization

An organization puts your teammates into teams, the way people work: each team has a leader and its members, teams can sit inside other teams, and you're at the top.
You see the whole organization as one tree, see at a glance who's working and on what, and send one message to a whole team.

![The Organization view: you at the top, the App team (Builder leading, Tester) and the Review team (Reviewer), with the chat beside the tree](/screenshots/organization-tree.png)

This page shows you around.
The next two say how to [build your organization](organization-build.md) and how to [message your team](organization-messages.md).

## The words

- **Unit:** a group in your organization, such as a team or a department.
  TeamRun calls them all units.
- **Type:** what kind of unit it is, which you name yourself, such as Team, Department or Branch.
  Each type can have a color and an icon.
  A unit takes its type's color unless you give it its own.
  The **Delete** button and confirmation name the unit itself, such as **Delete App**.
- **Leader:** the teammate who leads a unit.
  A unit can also have no leader: it only groups people, and its members, and the leaders of units inside it, report to the nearest leader above it, or to you.
- **Reports to:** whom a teammate or a unit answers to: a unit's leader, another teammate, or you.
- **Your direct reports:** the teammates and units right under you, and everyone with no leader above them: the members of a unit with no leader under no leader, and the leaders of the units inside such a unit.

You can keep several organizations, each with its own name, units, types and layout: for example one per project or per client.
A teammate can be in several organizations, and a new teammate joins none until you add it.

## Open the Organization view

In the Explorer, under **Organizations**, choose an organization's name, or **Open organization** in its row's menu.

Each organization opens in its own tab, titled with its name.

No organization yet?
Choose **+** (**New organization**) on the **Organizations** header in the Explorer, give it a name, and [build it](organization-build.md).

## Read the tree

The tree starts with **You** at the top.
Under you are your direct reports and your top-level units; under each unit, its leader's card, then its members' cards, and any units inside it, nested as deep as you like.

The header above the tree shows the **Status key**, what each color means, and a headcount such as `4 teammates · 3 units`.

You move around the tree like a map:

- **Pan:** press on the canvas and drag.
- **Zoom** in and out, and **fit** the whole tree to the view, with the controls on the canvas.
- The **overview map** shows where you are in a large organization.

![The canvas's zoom, Fit, 100% and overview map controls](/screenshots/organization-canvas-controls.png)

A unit's card shows its type's icon, when it has one, in the unit's color, its name, how many teammates it holds, and a summary such as `2 working · 1 idle`.
A unit's **Hide App's members** button (named after the unit) folds it, so its cards hide behind a line such as `3 members hidden`; **Show App's members** opens it again.
TeamRun keeps which units you folded across a restart.

## What a card tells you

Each teammate's card shows its name, its role if it has one, and what's happening now.

### Status

| Status | What it means |
|---|---|
| **Working** | One of its replies is running. Its dot fades in and out. |
| **Waiting for you** | It waits for your approval or your answer to a question, or a reply in its Organization chat does. |
| **For you, no rush** | It has something for you to decide or look at that can wait. A blue dot marks it, and fades in and out while the teammate works. |
| **Idle** | Nothing is running. |
| **Can't work** | It can't run until you fix something, such as a provider that was removed, turned off or signed out. A red ring marks it, and the card says what to fix. |
| **Usage limit** | Its provider's plan is used up, and [Sustain](sustain.md) can't move it elsewhere. A red ring marks it, with the limit's name and when it ends if the provider says so, such as "5-hour limit until 2:00 PM". |

A reply that failed doesn't change that: the teammate goes back to Idle.
What a teammate flags for you is on [Write to your teammates](messages.md#flags-for-you).

### Choose what cards show

By default a card shows its **Status** and its **Current activity**: the chat it's working in and for how long, such as `3 min`, or **Nothing running**.
While something waits for you, the card names the chat it waits in.

Choose **Cards show** in the header to choose the fields for every card, under **Every card shows**:

- **Status**
- **Current activity:** the chat's name on one line, ending in `…` when it doesn't fit, with its time beside it, or under it when both don't fit.
- **Usage today:** how much of its plan's first limit is used, such as `42%`, turning to the warning color from 80%.
  Once that limit stops the teammate, the card says when the account is back instead: in its **Status**, or here when the card doesn't show **Status**.
  Only providers that report plan usage show it; see [What each provider can do](provider-features.md).
- **Last message:** the start of its latest finished reply, up to two lines, as plain text without its Markdown marks.
- **Model and effort**, by the provider's own ids, such as `gpt-5.5 · high`.
  A teammate on **Default model** has no such line.
- **Git branch** of the folder it works in, or **No Git repository** when the folder isn't one, and **Pull requests** of the folders it works in.
  A line too long for the card ends in `…`; point at it to read all of it.
- **Documents:** the Markdown and text files (`.md`, `.markdown` and `.txt`) its finished replies changed and left in place, newest first, up to 20, or **None**.
  The line shows how many and the first two names, such as `20 files · NOTE.md, 1080.md, +18`.
  With more than two files, choose the line to list every name, and choose it again to fold the list.
- **Artifacts:** the pages and canvases it edited, such as `Canvas: Pricing`, or **No artifacts yet**; see [Tools teammates use](tools.md#teamruns-own-tools).

To choose for one card only, open that card's own menu (its tune button) and tick its fields under, for example, **Builder's card shows**.
A card's own choice wins over the header's; **Use what every card shows** goes back, and **Clear every card's own choice**, in the header's menu, does it for every card.
TeamRun keeps the fields you chose across a restart.

![Ray's card working in Organization · Ray, with its last message as plain text, No Git repository, and its line of 20 files, cut at the card's edge](/screenshots/organization-card-fields.png)

![The Cards show menu open, with Every card shows and its fields](/screenshots/organization-cards-show.png)

### The details

Point at a card, or reach it with Tab, to see its details:

- **Status**, and **Reports to**: the teammate or leader above it, or **You**.
- **Model**, and **Usage**, such as `42% used · 5h`, or **Not reported**.
- **Works in:** its Organization chat's project or attached folder, or **Its own folder**, also when the chat works in the organization's default folder.
- **Last said:** its last words, up to three lines, and how long ago.
- **Now:** every reply it's running, with how long.

![Builder's card details open: status, who it reports to, model, usage, where it works and what it last said](/screenshots/organization-details.png)

## Messages you can watch

When you send a message, you can watch it travel along the lines of the tree: a dotted flow while it's being written, a pulse when it's sent, then a glow on the card that receives it.
Teammates' messages to each other show the same way.
A line takes the color of the unit the message comes from, or else of the one it goes to.

![A message on its way from you to Builder and Tester: small dots along the lines of the tree, down to each card](/screenshots/organization-message-moving.png)

If you'd rather the tree stayed still, turn off **Show messages moving in the organization** in [Settings](settings.md#organization).
It also stays still while your system asks for reduced motion.

## What your teammates know

Every message you send a teammate from the organization tells it where it sits: which unit it leads or belongs to, whom it reports to, and who reports to it.
When a teammate lists its teammates, it also sees each one's unit and manager.
So a leader knows who's on its team, and can hand work to them.
When it hands work to one of its direct reports, it hears back: once that teammate's reply, and any work it passes on in that chat, has ended, the leader gets a new reply that starts with what came back, as [When work comes back](approving.md#when-work-comes-back) shows.
At the limit of **Teammate hand-offs**, in [Settings](settings.md#replies), the chain stops and starts no further reply.

More on this is on [Message your team](organization-messages.md#what-a-teammate-is-told).

## Where to next

- [Build your organization](organization-build.md): add units, leaders and teammates, and move them around.
- [Message your team](organization-messages.md): talk to one teammate, a unit, every leader or everyone.
