# Phase 3 report — visibility and system layers

Date: 2026-12-25 · App version 0.1.0 · Status: **built and verified**

You started this phase with "Start Phase 3" and opened the reference for a look ("It is
open now"). Every decision that is yours is in section 11; none of them was taken for you
in a way that is hard to undo.

## 1. Summary

What is shown, faded or hidden now works as it does in the reference, as far as it was seen
there.

- **Layer control.** A click on a system button opens a narrow column that rises from the
  button, with plus above minus. Minus steps down to "Off", plus steps up again. With every
  system off, the empty view says so.
- **Badge and "Show hidden".** A system button carries a badge while anything of the system
  is hidden or faded; the column then has "Show hidden" on top, which brings it all back.
- **Shown, faded or hidden.** HIDE and FADE of the selection are switches. The joint
  surfaces of a bone go with it. A faded structure can still be clicked.
- **"Hide others" and "Fade others"**, from the menu beside HIDE and FADE and from the menu
  of a row of the tree. Fade others lasts as long as the selection; Hide others stays.
- **The tree shows what is hidden**: grey rows with a crossed eye, and a sign on the rows
  above for "shown in part". The eye of a system row switches the whole system with one
  click.
- **Choosing what is out of view shows it.** A hidden structure, or a structure of a system
  that is off, comes into view alone when it is chosen in the tree, in a search or in the
  path.
- **Undo and Redo** take back and repeat each of these, one step for each press.
- **Every change of what is shown is a short fade**, a quarter of a second long, as measured
  in your recordings.
- **The system bar fits the small window** (882 x 693) in which the reference was recorded.

How the reference was used: a third look on 25 December, through its normal interface only,
with the Skeletal system alone switched on (ADD-57 to ADD-73 in
`docs/RESEARCH_ADDENDUM.md`). Store, Settings and the account were not opened, nothing was
saved, and no picture was kept. For the fade, two of your research recordings were measured
frame by frame (ADD-74); they were only read. Nothing of the reference was copied: the
drawing of the empty view, the sign for "shown in part", the words and the colours are our
own.

Two things are **not** built the way the brief or the requirements word them, because the
reference does something else and hard rule 6 says to follow it: "Off" in one action is the
eye of the system's row in the tree, not a button in the layer control (question 1), and
there is no "reset all" (question 2).

## 2. What was built

| Area                      | What exists now                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Layer control             | A column as wide as the system button, rising from it: a round plus above a round minus. It stays open while they are pressed; a second click on the system button, a click elsewhere or Escape closes it. The state is written on the button ("Bone", "Off"). The button that cannot go further is dimmed and keeps the keyboard (D-53)                                                                                  |
| Off and on again          | A system that was switched off comes back whole: what was hidden or faded in it is forgotten and the badge is gone. Undo goes back step by step and brings the hidden structures back with the step that had them (ADD-60)                                                                                                                                                                                                |
| Every system off          | The view is empty and shows a figure in broken lines, "Nothing is switched on" and "Choose a body system in the bar below to show it." Our own drawing and words (D-54)                                                                                                                                                                                                                                                   |
| Badge and "Show hidden"   | The badge for hidden and for faded structures. "Show hidden" is a filled round button on top of the column; it shows everything of the system again, the badge goes and the column stays open (D-55)                                                                                                                                                                                                                      |
| HIDE and FADE             | One of three states for a structure. HIDE on a faded structure hides it and FADE is no longer lit; HIDE once more shows it plain. HIDE leaves the selection, the path and the sheet. Neither can be used to hide a whole system, and neither can be used while the system of the selection is switched off (D-56)                                                                                                         |
| Joint surfaces            | Hiding, showing or sparing a bone takes its joint surfaces along; a surface can still be handled by itself. They also fade with their bone, which was not seen (D-57)                                                                                                                                                                                                                                                     |
| Faded structures          | See-through, both sides drawn, in the order from back to front structure by structure. A click meets the front-most structure that is drawn at all, faded ones included (D-59)                                                                                                                                                                                                                                            |
| Menu beside HIDE and FADE | "Hide others" and "Fade others". The one in force is bold and the menu button is lit; chosen again it ends; the other one replaces it. The view does not move (D-60)                                                                                                                                                                                                                                                      |
| — Fade others             | Belongs to the selection: everything else is see-through until the selection changes or closes; no badge is left                                                                                                                                                                                                                                                                                                          |
| — Hide others             | Stays: the others are really hidden, the system carries the badge, the tree shows the crossed eyes. Ending it puts back only what that choice had hidden. It counts as in force only while one of the others is still hidden                                                                                                                                                                                              |
| The tree                  | A hidden row is grey and keeps its crossed eye and its menu button in sight. The rows above it, up to the system, carry a half-filled disc for "shown in part"; the badge of the system button is the same sign. The eye never selects. A click on the sign shows everything under that row. The eye of a system row switches the system (D-58)                                                                           |
| Menu of a row             | Opens without selecting the row. Hide, Hide others, Fade, Fade others; for a system row only Fade. "Hide others" and "Fade others" of a row make that row the selection and take it to the top of the tree (D-61)                                                                                                                                                                                                         |
| Choosing what is hidden   | A hidden row that is chosen is shown, selected and framed in one step; whatever else is hidden stays hidden. With its system off, the structure appears alone: the system is on with the badge and everything else of it hidden. The same from a search result and from the path (D-55)                                                                                                                                   |
| Undo and Redo             | One step for plus or minus, HIDE, FADE, a choice in either menu, the eye, "Show hidden" and closing a selection. An action that does several things is one step (D-62)                                                                                                                                                                                                                                                    |
| The fade                  | Every change of what is shown fades evenly over a quarter of a second: the picture as it was lies over the view and fades out over the new one. A change of the selection alone does not fade, and nothing fades where less motion is asked for. A change that comes during a fade goes on from what is on the screen (D-63)                                                                                              |
| System bar, small window  | The labels under the buttons shrink with the room, down to nine pixels, so all thirteen buttons stand side by side at 882 pixels (D-64)                                                                                                                                                                                                                                                                                   |
| Keyboard, screen readers  | The dimmed step button stays a stop of the Tab key; after "Show hidden" the keyboard is on the step button below it; the two "others" are announced as switches that are on or off, and the menu button says which one is in force. When Escape or Undo takes away what had the keyboard, it goes to the layer control it was in, else to the 3D view (D-66). A row of the tree is called by all the text it shows (D-65) |

## 3. Verification

All of these were run on the final state of the code, one after another, on 25 December.

| Check                            | Result                                                                                                                                                                                                                                                                                                                    |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`                      | clean (warnings fail the run)                                                                                                                                                                                                                                                                                             |
| `pnpm typecheck`                 | clean                                                                                                                                                                                                                                                                                                                     |
| `pnpm content:check`             | 0 errors                                                                                                                                                                                                                                                                                                                  |
| `pnpm assets:check`              | 0 errors, 0 warnings                                                                                                                                                                                                                                                                                                      |
| `pnpm test`                      | **516 tests in 37 files pass** (Phase 2: 443 in 32)                                                                                                                                                                                                                                                                       |
| `pnpm build`                     | succeeds                                                                                                                                                                                                                                                                                                                  |
| `pnpm e2e`                       | **75 tests in 7 files pass** (Chromium; 1102 x 866, 1440 x 900 and 882 x 693), in 24.0 minutes (Phase 2: 52 in 6)                                                                                                                                                                                                         |
| `pnpm screenshots phase3 phase2` | 15 runs pass (5.4 minutes): the 31 pictures of this phase and the 22 of Phase 2, taken from the final code. I looked at nine of this phase's pictures from this run, and at the others from the run before it, which was made before the reviewer's corrections; none of those corrections changes what the pictures show |
| `pnpm measure`                   | not repeated: the tree and the 3D view are drawn as in Phase 2. What the fade costs was read once by hand (section 8)                                                                                                                                                                                                     |

New tests: 73 unit tests (the three states and the "others" in the store, what hiding acts
on, what a chosen structure brings into view, the eye, the signs and the menu of a row,
the layer control, the fade, the note of the empty view, the keyboard focus) and 23
browser tests (21 in `e2e/visibility.spec.ts`, 2 in `e2e/accessibility.spec.ts`).

### A second pair of eyes on the new code

Before closing the phase I had the new code read by a separate reviewer that had not
written it. It found nothing that crashes or loses data, and judged these sound: Undo and
Redo, the joint surfaces, the steps of a system, the eye and the signs of the tree, and the
fade apart from points 4 and 5 below. It named eight defects. All eight are corrected.

| #   | What was wrong                                                                                                                                                                                                                                                | What happens now                                                                                                                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | With a structure selected and its system switched off, HIDE and FADE could still be pressed. They wrote down a hidden or faded bone for a system that reads "Off": a badge on a system that shows nothing, and the bone came back see-through with the system | While the system of the selection is off, HIDE, FADE and the two "others" cannot be used. "Fade others" that is in force can still be ended (D-56, our design) |
| 2   | "Hide others" stayed in force after everything it had hidden was shown again from the tree: the menu button stayed lit over a model that showed everything, and the entry had to be chosen twice to hide again                                                | It is in force only while one of the others is still hidden (D-60)                                                                                             |
| 3   | "Hide others" or "Fade others" from the menu of a deep row with a long name could leave the row where it was instead of taking it to the top of the tree: the menu gave the keyboard back to the row with a scroll of its own, which stopped the first        | The row gets the keyboard without a second scroll, and goes to the top (D-61)                                                                                  |
| 4   | Closing a selection that had "Hide others" in force was faded although nothing was shown differently: the tint of the selection faded out, which a selection alone never does                                                                                 | The fade looks at what is shown, structure by structure (D-63)                                                                                                 |
| 5   | A second change within the quarter of a second of a fade (plus and minus quickly, Undo held down) cut the first fade: the picture jumped                                                                                                                      | The new fade goes on from what is on the screen at that moment (D-63, our design)                                                                              |
| 6   | "Nothing is switched on" might never be read out by a screen reader: the line appeared together with its text                                                                                                                                                 | The line is in the page from the start and only its text changes (D-54)                                                                                        |
| 7   | The keyboard focus was lost when a key took away the button that had it: Escape with the focus in the sheet of the selection or in the menu beside HIDE and FADE, Undo with the focus on "Show hidden"                                                        | The focus goes to the layer control it was in, else to the 3D view (D-66, our design)                                                                          |
| 8   | Ending "Hide others" could show a bone that had been shown again and then hidden by hand in between                                                                                                                                                           | What came back by other means is no longer the command's to put back (D-60)                                                                                    |

For 1, 2, 3, 5, 6, 7 and 8 a test was written first and seen to fail on the code as it
was: 3 in the test browser, the others as unit tests. For 4 the comparison is unit-tested,
and a browser test now counts the fades; that one was written after the correction.
Point 7 was there since Phase 2 for the sheet of a selection; this phase added the menu
and "Show hidden". Its three cases are also run in the test browser with real key presses;
that test was written after the correction.

Named by the reviewer and left as they are:

- **FADE on a group of which a part is hidden** fades all of it (issue 9 of section 6,
  question 7).
- **For the first system with several layers, and the second system with structures**
  (Phase 8). None of these can be reached today: a step is taken as a depth by its place
  in the list, and nothing checks that the list of layers is in that order; the arteries
  and the veins belong to one system and would share one state and one badge; choosing a
  structure of a deeper layer does not raise the step of its system; after "Show hidden"
  the keyboard goes to minus also where plus is the button below it.
- **What it could not judge by reading**: what a screen reader really says, what the
  fade costs on this machine (section 8), and what the reference does with HIDE and FADE
  on a selection whose system is off (section 7).

A new accessibility test of this phase also found a defect in code of Phase 2: a row of
the tree with a second line or the hint "Planned" was named by its first line alone, which
fails the rule that a control is called by the text it shows. Corrected (D-65).

## 4. Pictures compared with the research screenshots

The pictures are in `docs/screenshots/phase3/`: fifteen at 1102 x 866, the same fifteen
at 882 x 693 (`small-…`), which is what the reference's window is for a page (ADD-56), and
one of the wide layout. Only layout and behaviour were compared. Drawings, icons, words
and colours are our own and are meant to differ (hard rule 4).

| Our picture                              | Research screenshot                                        | What agrees                                                                                                                                  | What differs                                                                                                               |
| ---------------------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `01-layer-control`                       | `15_01`, `11_21`                                           | A narrow column rises from the system button and is as wide as it, with a round plus above a round minus. The state is written on the button | The reference's pictures are of systems with several layers ("Layer 6", "Layer 7"). The skeleton has "Bone" and "Off" only |
| `02-all-systems-off`                     | none; seen on 25 December (ADD-59)                         | The view is empty, with a line drawing and two lines of text in its middle. Every button reads "Off"                                         | The drawing and the words are our own                                                                                      |
| `03-fade-on`                             | `12_03`                                                    | The bone is see-through and FADE is lit. HIDE, FADE and the menu button stand above the sheet at the left                                    | How see-through it is was set from the recordings (D-56) and not compared at close range                                   |
| `04-others-menu`                         | `12_05`                                                    | The menu opens beside its button, with "Hide others" and "Fade others"                                                                       | —                                                                                                                          |
| `05-fade-others`                         | `12_06`                                                    | Everything else is see-through; the selection stays plain and tinted                                                                         | —                                                                                                                          |
| `06-others-menu-in-force`                | none; seen on 25 December (ADD-68)                         | The entry in force is bold and the menu button is lit                                                                                        | —                                                                                                                          |
| `07-hide-others`                         | `12_09`                                                    | Only the selection is left, with its joint surfaces                                                                                          | —                                                                                                                          |
| `08-sheet-closed-badge`                  | `12_10`, `16_19`                                           | With the sheet closed, the system button carries a badge at the top right of its icon                                                        | The sign in the badge is our own                                                                                           |
| `09-show-hidden`                         | `12_11`, `11_20`, `11_21`                                  | A third round button, "Show hidden", stands on top of the column with its name under it                                                      | —                                                                                                                          |
| `10-tree-hidden-rows`                    | none; seen on 25 December (ADD-65)                         | Hidden rows are grey with a crossed eye and their menu button. The rows above carry the sign for "shown in part"                             | The sign is our own                                                                                                        |
| `11-row-menu-of-a-hidden-row`            | none; seen on 25 December (ADD-71, ADD-72)                 | The menu opens beside the button of the row, and the row is not selected by it                                                               | —                                                                                                                          |
| `12-hidden-row-chosen`                   | `11_14`                                                    | The chosen row is shown, selected and framed. It stands at the top of the tree with its eye and its menu button                              | —                                                                                                                          |
| `13-tree-system-off`                     | `11_22`                                                    | The system reads "Off", and every row of it in the tree carries the crossed eye                                                              | In the small window the tree panel covers part of the note of the empty view (issue 13)                                    |
| `14-brought-out-of-a-system-that-is-off` | `11_14`, `11_16`                                           | The structure appears alone, its system is on again, and the rows that are still hidden keep their crossed eyes                              | —                                                                                                                          |
| `15-system-on-with-badge`                | `11_16`, `11_19`                                           | After the sheet is closed the system stays on and carries the badge                                                                          | —                                                                                                                          |
| `wide-16-fade-others`                    | none of this state; the wide layout is in `00_07`, `00_08` | The sheet stands at the left, with HIDE, FADE and the menu button in it, and the system bar stays in sight (D-13)                            | Not compared: no recording shows "Fade others" in the wide window                                                          |

Two things that look like faults and are not:

- **A structure chosen in the tree can lie behind the tree panel** (`small-12`, `small-14`,
  `small-15`). The view puts a chosen structure at half the height and 114 pixels right of
  the middle whatever is open (ADD-35, ADD-42), and in a small window that is where the
  panel stands. The reference does the same: in `11_14` the chosen structure shows only at
  the edge of its panel.
- **The system bar is covered while a selection is open** in the narrow window, as in the
  reference (INT-113).

No picture led to a correction of the layout.

## 5. Status of each research ID

`docs/TRACEABILITY.md`, section 6, has the table with files and tests.

| ID                        | Status                 | Note                                                                                                                                                                   |
| ------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DR-20 (remainder)         | done, **not verified** | Faded structures are drawn see-through in the order structure by structure (D-59). No picture of ours was compared with the reference at close range                   |
| DR-24                     | done                   | Three states, the "others", Show hidden, the badge                                                                                                                     |
| DR-25                     | done for what exists   | Selection, camera and everything that is shown. Annotations come with the tools (Phase 5)                                                                              |
| DR-26                     | done as observed       | From Phase 2: one Escape for everything. The new menus and the layer control close with it                                                                             |
| DR-27                     | done                   | Tested with the skeleton switched off, because no other system has structures yet. "Reverting is a single action": one Undo, or the eye of the system row (question 1) |
| DR-28                     | done as you decided    | Home resets the view and the selection (D-11). A "reset all" is not built (question 2)                                                                                 |
| F-27 (HIDE, FADE)         | done                   |                                                                                                                                                                        |
| F-28 (the others)         | done                   | From the menu beside HIDE and FADE and from the menu of a row                                                                                                          |
| F-29 (eye of a row)       | done                   | Also the sign for "shown in part" and the eye of a system row                                                                                                          |
| F-30 (Show hidden)        | done                   |                                                                                                                                                                        |
| F-31 (layer control)      | **partial**            | Done for the skeleton, which has two steps. The steps of a system with several layers are built as logic only; the other systems have no structures before Phase 8     |
| F-32 (Undo, Redo)         | done                   | One step for each press                                                                                                                                                |
| INT-022                   | done                   | The control opens above the button                                                                                                                                     |
| INT-023                   | **partial**            | Plus adds a layer and the label changes: the skeleton's "Off" and "Bone" only. "Layer 1", "Layer 2" need a system with layers (Phase 8)                                |
| INT-024                   | done                   | The fade, as measured (ADD-74). The skeleton going off and on is in no recording and is taken to be the same                                                           |
| INT-105                   | done with the skeleton | A structure of a system that is off is shown when chosen, and the rows above carry the sign. Not verified with a second system                                         |
| INT-106                   | done                   | Home leaves the systems alone; the badge shows on the system that was brought on                                                                                       |
| INT-107                   | done                   | Undo, Redo, HIDE                                                                                                                                                       |
| INT-108                   | **partial**            | Show hidden, plus and minus in the control; at "Off" the badge and Show hidden are gone. Stepping down through several layers: logic only                              |
| INT-109                   | nothing to build       | The entry only notes that the recording ended where it began                                                                                                           |
| INT-110                   | done                   | FADE as a switch                                                                                                                                                       |
| INT-111                   | done                   | Fade others, with Undo and Redo                                                                                                                                        |
| INT-112                   | done                   | Hide others; the joint surfaces of the bone that is left stay                                                                                                          |
| INT-113                   | done                   | The badge with the sheet closed, and Show hidden                                                                                                                       |
| Carried over from Phase 2 | done                   | The menu button beside HIDE and FADE; "Hide others" and "Fade others" of a row; a search match of a system that is off; the system bar at 882 x 693                    |
| Carried over, still open  | —                      | The eye does not know about layers: no system has more than one yet (D-58)                                                                                             |

## 6. Known issues and limits

1. **Layers of a system with several layers** are built as logic and tested with the two
   steps of the skeleton. The first system that has layers (Phase 8) will show whether the
   steps, the labels and the eye of the tree behave as in the reference.
2. **Faded structures are put in order structure by structure**, not pixel by pixel. Where
   two faded structures reach through each other, or one lies round another, a few pixels
   can be drawn in the wrong order (D-59).
3. **The fade is a fade between two pictures.** While it lasts, a still picture of the view
   as it was lies over the view. If the view moves in that quarter of a second (a hidden
   row is chosen in the tree and the view sets off towards it), the old picture stands
   still while it fades. When you move the view yourself in that time (a press on it, the
   wheel, a key), the picture is let go at once. How the reference looks while a structure
   appears and the view moves was not compared.
4. **The fade costs one more drawing of the view** and one copy of the picture for each
   change. See section 8.
5. **The labels of the system bar are nine pixels high in the small window.** That is what
   fits beside thirteen buttons; the reference's labels are small there too.
6. **The eye of the tree looks at what is hidden, not at layers** (D-58). With one layer
   per system there is no difference yet.
7. **In the narrow window the system bar is covered while a selection is open**, as in the
   reference: the badge is seen once the sheet is closed (INT-113).
8. **The selection tint does not fade**; it changes at once. Whether it fades in the
   reference was not measured.
9. **FADE on a group of which a part is hidden** brings the hidden members into view
   see-through, and FADE once more shows the whole group plain. After "Hide others", FADE
   on the row "Skeletal System" therefore shows the whole skeleton faded. It follows from
   the three states, structure by structure; what the reference does was not seen
   (question 7).
10. **A fade that is running is not cut short** when less motion is switched on in that
    quarter of a second, and a window that is resized in it stretches the kept picture
    until the fade is over.
11. **The keyboard focus is looked after for Escape, Undo and Redo only** (D-66). A button
    that takes itself away when it is pressed with the keyboard (the close button of the
    sheet, Undo at its last step) leaves the focus where the browser puts it, as before
    this phase.
12. From earlier phases and unchanged: issues 1, 3 to 8 and 10 of the Phase 2 report.
    Issues 2 and 9 of that list are done.
13. **In the small window the tree panel covers part of the note of the empty view**
    ("Nothing is switched on"). The note stands in the middle of the whole view. Whether
    the reference's note is covered in the same way was not noted.

## 7. Not verified

- **A second body system.** Everything that concerns two systems at once could only be
  built as logic: "Hide others" with two systems on, a structure brought out of one system
  while another is shown, the layer steps beyond "Off" and "Bone".
- **Faded structures at close range** against the reference.
- **The fade against the reference by eye.** It was measured in the recordings and built to
  those numbers; I did not put the two side by side.
- **The fade on other machines and browsers.** Seen in Chromium: in the test browser, and
  once by hand in the preview window with this laptop's graphics chip.
- **A screen reader** on the new controls. The names, states and roles are tested; how
  they are spoken was not listened to.
- **Touch.** None of it was tried on a touch screen.
- **Browsers other than Chromium.**
- **HIDE and FADE of a selection whose system is off.** The app does not offer them
  (D-56); what the reference does there was not looked at.
- **What the third look did not reach** in the reference; the list is at the end of
  section A5 of `docs/RESEARCH_ADDENDUM.md`, and question 4 names the points that matter.

## 8. What the fade costs

For every change of what is shown the 3D view is drawn once more, as it still is, and that
picture is copied onto a second canvas, which is then faded out by the browser. While
nothing changes, the second canvas has no size and costs nothing.

One reading, taken by hand on 25 December in the preview window of the development setup
(Chromium, this laptop's graphics chip, the detailed model, a view of 574 by 674 points at
125 %): the time from a press of plus or minus to the next picture, eight presses each way.

| Press                        | With the fade          | Without it (less motion) |
| ---------------------------- | ---------------------- | ------------------------ |
| Minus: the skeleton goes off | about 50 ms (20 to 66) | about 13 ms (10 to 51)   |
| Plus: the skeleton comes on  | about 50 ms (33 to 66) | about 50 ms (16 to 51)   |

Read: the fade costs about one more drawing of the view as it was. Where that is the whole
skeleton (it goes off), the next picture comes two frames later, about 35 ms. Where it is
the empty view (it comes on), nothing is added that these readings can show. The copy
itself did not show. One of the sixteen presses with the fade took a full second (the
third; it did not come again, and I do not know why).

This is the order of magnitude on one slow machine, in a development build, from one
sitting. It is not a proof of anything.

No frame rate is claimed from this machine. The measurements of the 3D view (Phase 1) were
not repeated in this phase.

## 9. What to check by hand

```powershell
pnpm dev
```

Open <http://localhost:5173>, or the live site.

1. Click "Skeletal" in the bar at the bottom: a small column with plus and minus rises from
   the button. Press minus: the skeleton fades away, the button reads "Off" and the view
   says that nothing is switched on. Press plus: it comes back. Click the button again: the
   column closes.
2. Click the left thigh bone and press FADE: it turns see-through and FADE is lit. Press
   HIDE: it is gone, HIDE is lit and FADE is not. Press HIDE again: it is back, plain.
3. With the bone selected, press the button with three dots beside FADE and choose "Fade
   others": everything else turns see-through. Click one of the faded bones: it becomes the
   selection and the fading ends.
4. Select a bone, choose "Hide others", then close the sheet: the others stay hidden and
   the Skeletal button carries a badge. Click it and press "Show hidden".
5. Open the Anatomy Tree and hide a few bones with their eyes: their rows turn grey, and the
   rows above them carry a half-filled disc. Click one of those discs: everything under
   that row is shown again.
6. In the tree, click the eye of "Skeletal System": the whole skeleton is off with one
   click. Then search for "mandible" and choose the bone: it appears alone, and the
   Skeletal button reads "Bone" with a badge. Press Undo once: the system is off again.
7. Open the menu of a row that is not selected (three dots): the row is not selected by
   that. Choose "Hide others": the row becomes the selection and everything else is hidden.
8. Press Undo and Redo after each of these: one step for each press.
9. Make the window small (about 882 x 693): all thirteen buttons of the bar are in sight.
10. Compare each of these with the reference while it still runs, above all 1, 3, 4 and 6.

## 10. Our designs (not observed) — please confirm or change

Details are in `docs/DECISIONS.md`.

| ID   | Design                                                                                                                                                         |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-52 | "Off" in one action is the eye of the system's row; the layer control gets no button of its own for it (question 1)                                            |
| D-53 | The dimmed button of the layer control keeps the keyboard; a click elsewhere and Escape close the control                                                      |
| D-53 | A system that the eye of its row switches on comes on at the step that shows all of it                                                                         |
| D-54 | The drawing and the words of the empty view                                                                                                                    |
| D-55 | A search result and a level of the path show a hidden structure, as a row of the tree does; a group of which a part is in view is taken as it is               |
| D-55 | After "Show hidden" the keyboard is on the step button below it; "Show hidden" leaves "Fade others" in force                                                   |
| D-56 | HIDE and FADE of a group are lit when all of it is hidden or faded; the strength of the fading (16 % a side)                                                   |
| D-57 | Joint surfaces fade with their bone                                                                                                                            |
| D-58 | The sign for "shown in part" is a half-filled disc; the crossed eye of a row whose system is off brings that row into view                                     |
| D-59 | Faded structures are put in order structure by structure                                                                                                       |
| D-60 | "The others" are the other structures of every system that is on; a hidden selection comes into view for "Hide others" and "Fade others"                       |
| D-60 | The two "others" are announced as switches; Home ends "Fade others"                                                                                            |
| D-61 | Hide of the row menu is a switch; "Fade others" of a row selects it; the menu of a row whose system is off offers nothing                                      |
| D-62 | Actions that do several things are one step for Undo; the names of the steps in the tooltip                                                                    |
| D-63 | How the fade is made; none for a selection alone and none where less motion is wanted; the skeleton going off and on fades like the muscle layers              |
| D-64 | The labels of the system bar shrink with the room, down to nine pixels                                                                                         |
| D-56 | FADE on a group of which a part is hidden fades all of it (question 7)                                                                                         |
| D-56 | HIDE, FADE and the two "others" cannot be used while the system of the selection is switched off                                                               |
| D-60 | "Hide others" is in force only while one of the others is still hidden; what came back by other means is not put back when it is ended                         |
| D-61 | The row that an "others" entry of its menu selects goes to the top of the tree and has the keyboard                                                            |
| D-63 | A change during a fade goes on from what is on the screen; the kept picture is let go when you move the view; nothing fades where nothing is shown differently |
| D-65 | A row of the tree is called by all the text it shows, for people who speak to the computer (WCAG 2.5.3)                                                        |
| D-66 | After Escape, Undo or Redo the keyboard focus is not left on nothing: it goes to the layer control it was in, else to the 3D view                              |

## 11. Questions for you

1. **"Off" in one action.** The brief asks for it in the layer control. The reference has
   plus and minus there and nothing else, and switches a whole system off with one click on
   the eye of its row in the tree; the app does the same. For the skeleton one press of
   minus is "Off" anyway. It matters from the muscular system on (Phase 8), which has
   several layers. Shall the layer control get an "Off" button of its own then, which the
   reference does not have, or is the eye in the tree enough?
2. **"Reset all".** The requirements (DR-28) let Home reset the view only "or offer an
   optional reset all". Home is as you decided: the view and the selection. The reference
   has no "reset all", and I built none. Do you want one, and where?
3. **The size to compare at** (question 9 of the Phase 2 report, still open). The pictures
   of this phase are taken at both sizes: 1102 x 866 as the brief says, and 882 x 693, which
   is what the reference's window is for a page. The system bar now fits the small size
   with labels of nine pixels. Is that the way to go on?
4. **What the look at the reference did not reach.** If the trial still runs and you allow
   another short look, these would turn guesses into observations: whether joint surfaces
   fade with their bone; "Fade others" and "Hide" chosen in the menu of a row; Escape and a
   click on the model while the layer control is open; "Show hidden" while "Fade others" is
   in force; "Hide others" with a second system switched on; the skeleton itself fading
   when it is switched off; whether the tint of a selection fades; whether HIDE and FADE
   can be pressed while the system of the selection is off, and what they do then. All of
   them are built as our design for now and listed in section 10.
5. **The fade.** It is built from numbers measured in two recordings: even, a quarter of a
   second. Please look at it once beside the reference (step 1 and step 2 of section 9) and
   say if it feels slower or faster than theirs.
6. **Two questions of the Phase 2 report are answered by the look of 25 December**: the eye
   of a system row switches the whole system (question 5, ADD-67), and the menu button of a
   row that is not selected opens the menu without selecting (question 8, ADD-71). The
   other questions of that report are still open, with those of `docs/PHASE_1_REPORT.md`
   (section 11) and `docs/SKELETON_MODEL_REPORT.md` (section 12).

7. **FADE on a group of which a part is hidden.** Hide a few bones of the skull, select the
   skull and press FADE: in the app the whole skull is see-through, the hidden bones
   included, and FADE once more shows all of it plain. The other reading would be that
   FADE leaves hidden bones hidden. I did not see what the reference does. Which do you
   want?

## 12. Next

Phase 4: Isolate, parts, landmarks, surfaces, sutures, craniometrics and slices. I wait for
your "go".
