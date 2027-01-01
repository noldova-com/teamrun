# Build your organization

This page shows how to make an organization, fill it with units and teammates, and change it as your work changes.
What the view shows is on [Organization](organization.md).

## A team of three, from scratch

Say you want an App team, led by Builder with Tester under it, and a Review team with Reviewer.

1. In the Explorer, choose **+** (**New organization**) on the **Organizations** header, type a name, and choose **Create**.
   Choose its row to open it.
2. In its header, choose **Edit structure**.
3. Under **You**, choose **Add unit**.
   A new organization has no types yet, so **New type** opens at once: type `Team` as the **Type name**, pick an **Icon** if you like, keep the **Color** TeamRun picked or choose another, and choose **Create**.
4. Back in **New unit**, type `App` as the **Unit name**.
5. Under **Leader**, choose Builder, or **New teammate…** to make it now.
   Choose **Create**.
6. Under the App team, right below Builder's card, choose **Add teammate**, pick Tester under **Teammate**, and choose **Add**.
   Tester joins App.
7. Under **You** again, choose **Add unit**: `Review`, type Team, no leader.
   Then **Add teammate** under it: Reviewer.
8. Choose **Done editing**.

![Edit structure on: Add teammate and Add unit under each card, and the App unit's editor beside the tree](/screenshots/organization-edit.png)

Now you can [message the App team](organization-messages.md) as one.

## Organizations

The Explorer's **Organizations** group lists your organizations, right after Pinned.
Under each one, its units and teammates stand as a tree, to any depth: first the teammates in no unit, then each unit with its own teammates and, after them, the units inside it.
A dot before each teammate's name shows its status.
Choose a unit's name to fold it with everything in it; it stays folded after a restart.
A folded unit shows a dot at its end when somebody inside waits for you, has something for you, or works.

Drag a teammate or a unit to move it in the organization:

- between two rows of its kind, where the line shows, it takes that place, also in another unit;
- onto a unit, which gets an outline, it goes into that unit;
- onto the organization's name, it goes out of every unit;
- outside the list, it stays where it was.

**Move to unit** in the row's menu (**More**, or right-click) does the same without dragging.
Within one list, a drag changes only the order, and whom a teammate reports to stays the same.

![The Explorer's Organizations group with one organization open as a tree: its units, the teammates in them with their status dots, and a folded unit with a dot because somebody in it works](/screenshots/organization-explorer.png)

- **Make one:** choose **+** on the **Organizations** header.
  A new organization starts empty, with no types.
- **Open it:** choose its name, which also folds or unfolds its row, or **Open organization** in its row's menu (**More**, or right-click).
  It opens in its own tab.
- **Rename it:** open its row's menu (**More**, or right-click) and choose **Rename**.
- **Give it a default folder:** **Set the default folder…** in its row's menu.
  Its teammates' Organization chats then work in that folder, unless a chat has a folder or a project of its own.
  **Change the default folder…** and **Clear the default folder** change it later, and the row's tooltip shows it.
- **Delete it:** **Delete** in its row's menu, then confirm.
  Its units go and its teammates leave it, but the teammates themselves and their chats stay: the chats then show in their project, or under Chats.
  You can delete your last organization too.

## Edit the structure

Choose **Edit structure** in the organization's header to change it; **Done editing** ends it.
While you edit:

- **Add unit** and **Add teammate** sit right under you, under each teammate's card, and under each unit's leader.
  Under a unit's leader, they add to that unit; under a teammate's card, what you add reports to that teammate.
- Every teammate's card has a **Reports to** choice.
- The panel beside the tree becomes the unit editor.

Editing doesn't stay on when you leave the view.

### Add a unit

1. Choose **Add unit** where the unit should go, such as under **You** or under a leader.
2. In **New unit**, type its **Unit name**.
3. Choose its **Type**, or **New type…** to make one.
   A unit needs a type; if you have none yet, **New type** opens at once.
4. Choose its **Leader**: any teammate, **New teammate…**, or **No leader**.
5. Choose **Create**.

### Add a teammate

1. Choose **Add teammate** where the teammate should go: under you, under a teammate's card, or under a unit's leader.
2. Under **Teammate**, choose one from your team, or **New teammate…** to make one (see [Teammates](teammates.md)).
3. Choose **Add**.

A teammate already in this organization moves to its new place.

### Move a unit or a teammate

- **Reports to:** on a teammate's card, choose whom it reports to: you, any teammate or any unit.
- **Drag:** drag a teammate's or a unit's card onto another card, or onto **You**, to place it there.

TeamRun refuses a move that would put something under itself, and says why before anything changes.

### Change a unit

Choose a unit's **Edit** button, or click its card, to open it in the unit editor:

- **Name** renames it.
- **Type** changes its type.
- **Color** gives the unit its own color, in place of its type's.
  The first swatch is the type's color with the type's icon, such as **Team's color**, and is checked while the unit follows its type.
  Choose it to take the unit's own color away again.
- **Leader** chooses its leader from its members, from any other teammate, or **No leader**.
  A leader from elsewhere moves into the unit.
- **Reports to** moves it under you, a teammate or another unit.
- **Delete** names the unit, such as **Delete App** for the App team.
  Check the name in the confirmation before you delete it.
  Its members leave it and its units move up; the confirmation says where they go.

![The unit editor for the App team with its name, type, color from its type, leader and reporting line](/screenshots/organization-unit-editor.png)

### Take a teammate out

- **Out of its unit:** on a member's card, choose **Move Tester out of App** (named after the teammate and unit), then **Move out**.
  It then reports to you.
- **Out of the organization:** on any teammate's card, choose **Remove Tester from the organization**, then **Remove**.
  The confirmation says whom the teammates and units under it will report to.
  The teammate keeps its chats, and **Add teammate** puts it back.

To rename a teammate, or change its provider or model, use its dialog in [Teammates](teammates.md).

## Types

Each organization has its own types, such as Team, Department or Branch.
A type's icon, in the unit's color, shows before its units' names in the tree, the unit editor and the Explorer, and choices name a unit with its type, such as `App (Team)`.
A type with a color and no icon shows a plain shape in its place.

To manage them, choose **Edit structure**, then **Types…**:

- **New type…** makes one, with its **Type name**, an optional **Icon** and a **Color**, a standard one or your own.
  TeamRun picks the standard color your types use least, so each new type looks different; you can choose another, or **None**.
- **Edit** on a type changes it.
- **Delete** on a type deletes it at once.
  A type that a unit still has can't be deleted: TeamRun says how many units have it, so you can give them another type first.

Two types in one organization can't share a name.

![The New type dialog with its name, icon and the color TeamRun picked](/screenshots/organization-type-dialog.png)

## Organizations from earlier versions

If you used TeamRun 0.0.8 or earlier, your departments became units of a type named Department, in an organization named My organization.
Types made before units had colors, and left without one, each got a standard color when you updated, in the order of the types and one your organization didn't use yet where it could, so your chart tells them apart.
