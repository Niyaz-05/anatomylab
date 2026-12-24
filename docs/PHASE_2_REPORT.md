# Phase 2 report — Anatomy Tree, search, path, selection sheet, Escape

Date: 2026-12-25 · App version 0.1.0 · Status: **built and verified**

You were away and had said to go on with the next step once Phase 1 was done. I read that
as your "go" for Phase 2 and for nothing beyond it. Every decision that is yours is in
section 11; none of them was taken for you in a way that is hard to undo.

## 1. Summary

The Anatomy Tree now works as the tree of the reference does, as far as the research shows
it, and the path and the selection sheet look and behave like theirs.

- The tree opens with the cursor in its search field. Typing reduces the tree to the rows
  that match and the rows above them, with the match in bold. The text is still there when
  the panel is opened again.
- Each row has an eye and a menu button behind its name. The eye hides and shows; the menu
  holds Hide, Hide others, Fade and Fade others.
- After a selection the selected row stands at the top of the tree. Deep rows make the tree
  scroll sideways, and long names run on to a second line.
- The path in the top bar is written as in the reference, keeps its lower levels when a
  level above is chosen, and marks the selected level.
- The sheet shows the Latin name in brackets, a picture for each section, and the other
  names of a structure behind a button.
- One press of Escape closes the open menu, the tree and the selection.
- A long list (one letter in the search field can list nearly a thousand rows) is drawn
  only around the part in view, as the requirements ask (DR-31).

The reference was not opened for this phase. Everything rests on the research documents and
screenshots, which I read again for the details the documents do not spell out; what they
add is written down as ADD-43 to ADD-56 in `docs/RESEARCH_ADDENDUM.md`. Nothing of the
reference was copied.

Three things of the brief are **not** built the way the brief words them, because the
reference does something else and hard rule 6 says to follow it: the order of search
results, the search text on reopening, and Escape in one step. They are questions 1, 2 and 4.

## 2. What was built

| Area                 | What exists now                                                                                                                                                                                                                                                                                                                               |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tree panel           | Title and close button, "Search this model" with the cursor in it, the tabs Structures and Mapped. Which rows are open is remembered while the panel is closed (D-44)                                                                                                                                                                         |
| Rows                 | The name wraps instead of being cut off. An eye and a menu button follow the name: on the row under the pointer, on the selected row, on the row the keyboard is on, and always on a hidden row. A hidden row is grey with a crossed eye; rows above it show an eye for "shown in part" (D-45)                                                |
| Row menu             | Hide, Hide others, Fade, Fade others. Hide and Fade work and carry a tick while they hold; the two "others" are listed and wait for Phase 3. For the row of a whole system only Fade can be used                                                                                                                                              |
| Scrolling            | A selection puts its row at the top of the tree and moves the tree sideways just far enough to show the name. Opening and closing rows never scrolls                                                                                                                                                                                          |
| Search               | The tree reduced to the matches and the rows above them, in the order of the tree; the match in bold; "No results" at the top left. Also by other names and by the Latin name, with the name that was found under the row; and the closest names after a slip of the keys (D-46, the last three ours)                                         |
| Path                 | Capitals, no sign between the levels, the selected level filled; regions shortly and without their side, a bone and its group in full; a long path cut off at the end away from the selected level; the lower levels are kept when a level above is chosen (D-47)                                                                             |
| Selection sheet      | The Latin name in brackets under the name; a picture above the name of each section (before it in the wide window); the other names behind a menu button, or a speaker alone for a structure with one name. Hide cannot be used for a whole system. At the lower edge it is 148 high, where the reference's measures about 156 (D-48, ADD-55) |
| Mapped tab           | A placeholder that says so (D-49, question 3)                                                                                                                                                                                                                                                                                                 |
| Escape               | One press closes the open menu, the side panel and the selection, and leaves the view where it is. Only while the model is the page in view (D-50)                                                                                                                                                                                            |
| Whole skeleton       | Its row in the tree shows the skeleton from behind, as in the reference (ADD-43)                                                                                                                                                                                                                                                              |
| Keyboard in the tree | Arrow keys, Home and End, typing a name, Enter and Space, Menu key and Shift+F10 for the row menu. A click on the eye leaves the keyboard on the row. The row the keyboard goes to is brought into view, sideways as well (D-44, D-45, ours)                                                                                                  |
| Long lists           | Up to 100 rows are drawn as before. Of a longer list the tree draws the rows in view and about 700 pixels above and below, and keeps the room of the others. End, Home, a typed name, a selection and the Tab key reach rows that are not drawn. No new package (D-51)                                                                        |

## 3. Verification

The first seven were run on the final state of the code, one after another. The last two
rows say when they were run.

| Check                | Result                                                                                                                                                                                                                                                                                                                                              |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`          | clean (warnings fail the run)                                                                                                                                                                                                                                                                                                                       |
| `pnpm typecheck`     | clean                                                                                                                                                                                                                                                                                                                                               |
| `pnpm content:check` | 0 errors                                                                                                                                                                                                                                                                                                                                            |
| `pnpm assets:check`  | 0 errors, 0 warnings                                                                                                                                                                                                                                                                                                                                |
| `pnpm test`          | **443 tests in 32 files pass** (Phase 1: 333 in 23)                                                                                                                                                                                                                                                                                                 |
| `pnpm build`         | succeeds                                                                                                                                                                                                                                                                                                                                            |
| `pnpm e2e`           | **52 tests in 6 files pass** (Chromium, 1102 x 866 and 1440 x 900), in 16.8 minutes (Phase 1: 38 in 5)                                                                                                                                                                                                                                              |
| `pnpm screenshots`   | 14 runs pass: every picture in `docs/screenshots/` was retaken (15 minutes) before the last five corrections, which change nothing that is seen. The 22 pictures of Phase 2 were then taken once more from the final code (6 runs, 2.6 minutes). I looked at six of those, at five more from the run before, and at one each of Phase 0 and Phase 1 |
| `pnpm measure`       | the tree only: 2 runs pass (47 seconds). Run before the last five corrections, which leave the drawing that is measured as it was. The measurements of the 3D view (Phase 1) were not repeated                                                                                                                                                      |

New tests: 110 unit tests (text search, the search of the tree, the rows and their
menu, the eye, the path, the list drawn in part, scrolling, the panel, Escape) and 14
browser tests (11 for the tree in `e2e/tree.spec.ts`, 3 for Escape in
`e2e/navigation.spec.ts`).

### A second pair of eyes on the new code

Before closing the phase I had the new code read by a separate reviewer that had not
written it. It found nothing that crashes or loses data, and named seven defects. I wrote a
test for each one first and saw all of them fail on the code as it was; then I corrected
the code.

| #   | What was wrong                                                                                                                                             | What happens now                                                                                                  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 1   | The rule for Escape also ran while the Hub, the Library or another page covered the model: a key pressed there closed the tree and the selection behind it | The rule holds only while the model is the page in view                                                           |
| 2   | "Escape belongs to an open dialog" could fail in a real browser: the dialog was gone by the time the rule looked for it                                    | The dialog closes and lets the key go no further. Shown with a real key press on the dialog of the design gallery |
| 3   | After a click on the eye or the menu button of a row, the arrow keys in the tree were dead                                                                 | The click leaves the keyboard on the row                                                                          |
| 4   | Typing a name in the tree: "fem…" jumped between two rows of the same name; a letter typed twice found nothing; a space always selected                    | A growing text stays on its row; a repeated letter steps on; a space is part of a text being typed                |
| 5   | The tree took the arrow keys also with Alt or Ctrl held, so Alt+Left ("Back") did nothing there                                                            | Keys with Alt, Ctrl or the command key are left to the browser                                                    |
| 6   | Escape pressed while a text was being composed (Chinese, Japanese, Korean input) cleared the field or the selection                                        | Escape belongs to the input method then                                                                           |
| 7   | The number of results might never be read out by a screen reader: the line appeared together with its first text                                           | The line is in the page from the start and only its text changes                                                  |

The reviewer also named things it could not judge from reading. What I did about them:

- **Sideways scroll and the keyboard.** After a deep row was selected, the arrow keys did
  not bring the tree back for rows that begin further left. Corrected: every step shows the
  row it goes to, and an end-to-end test walks down a list to see it.
- **A scrollbar that takes room** (the usual kind on Windows) lay over the last pixels the
  sideways rule counted on. Corrected and tested as logic; the test browser has no such
  scrollbar, so it is in section 7.
- **Escape on an open list of choices** (the two fields of Settings). In Chromium the list
  takes the key and the panel stays, which an end-to-end test now shows. For browsers that
  report the key there is a guard, tested as logic only.
- **The search keeps the scroll position** of the tree (INT-084): left as it is.
- Left as they are and listed in section 6 or 7: the menu of a row for one frame at the
  place of the menu before it; a popover that is older than a message above it; the Menu
  key in Firefox and Safari.

### And a second reading, of the long list alone

Drawing a list in part is the riskiest piece of this phase, so a second reviewer read only
that code, with one question: can rows go missing, stand in the wrong place, or be drawn
without end? It found no such defect, and named five smaller ones.

| #   | What was wrong                                                                                                                                                                                                                     | What happens now                                                              |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1   | The Tab key into a long list goes to the one row that is in the tab order, which may be the selected row far outside the part in view. The browser glided towards it and stopped short: the row with the keyboard was out of sight | The tree goes to that row at once                                             |
| 2   | After a short list had been shown in between (a search with few results), a long list no longer kept its width while it was scrolled sideways                                                                                      | It keeps its width again                                                      |
| 3   | A list that grew beyond 100 rows while it stood scrolled down (a row was opened) took the two-line rows above the view as one line high, so the rows in view could move                                                            | Rows are measured also while a list is short                                  |
| 4   | A jump that is given up left the tree drawing the rows of the place it had looked at. No way to get there was found                                                                                                                | The tree draws the rows of the place it stands at                             |
| 5   | "Full motion" in Settings did not make the tree glide on a system that asks for less motion                                                                                                                                        | The choice in Settings holds both ways, also for the row of tabs of the sheet |

For 1, 2 and 3 a test was written first and seen to fail: 1 in the test browser and as
logic, 2 and 3 as logic. Number 4 has no test, because no way to reach it was found.
Number 5 is checked in the test browser by a test that was written after the correction.

What that reviewer could not judge by reading:

- **An error that a browser reports on the window** when something that watches a size
  changes the size it watches. The console does not show it, so the tests could not have
  seen it. The long-list test now fails on any error of the window; none came.
- **Holding the rows in view still** while rows above them change (scroll anchoring), on
  which scrolling upwards relies: the same test turns the wheel upwards ten times and
  measures that a marked row moves by the step each time, to within two pixels. Chromium
  only.
- Not tried, and listed in section 7: a fast fling or a drag of the scrollbar through a
  long list, row heights under the zoom of the browser, and the Tab key into a long list in
  browsers other than Chromium.

## 4. Pictures compared with the research screenshots

Pictures of the running app at 1102 x 866 (one at 1440 x 900) are in
`docs/screenshots/phase2/`. They were compared with the research screenshots for
**behaviour and layout only**.

| Ours                               | Compared with          | Same                                                                                                                  | Different                                                                                                            |
| ---------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `01-tree-opened`                   | `00_16`, `12_35`       | Title and close button, search field with the cursor in it, two tabs, the systems                                     | The two tabs are two halves of one control in the reference; ours are tabs in our own look                           |
| `02-search-hyoid`                  | `06_58`                | The tree reduced to the match and the rows above it; only the matching part of the name is bold; a clear button       | —                                                                                                                    |
| `03-search-femur-selected`         | `12_32`, `12_33`       | The selected row bold on a lighter ground with eye and menu button behind the name                                    | The reference's path is cut off at the left; ours fits at this size and is cut off the same way at 882 x 693 (below) |
| `04-search-no-results`             | `12_31`                | The kept text with the new text added to it; "No results" at the top left                                             | —                                                                                                                    |
| `05-search-emptied`                | `12_34`                | The tree as it was before the search; the selection stays and its row is not in sight                                 | —                                                                                                                    |
| `06-search-by-another-name`        | —                      | —                                                                                                                     | Ours (D-46)                                                                                                          |
| `07-search-close-names`            | —                      | —                                                                                                                     | Ours (D-46)                                                                                                          |
| `08-search-cuboid-order`           | INT-096                | Facets that other bones have for the cuboid come before the cuboid itself: the order of the tree                      | The brief calls this a flaw (question 1)                                                                             |
| `09-deep-row-selected`             | INT-057, `12_33`       | The tree scrolled sideways; the selected row as far up as this short list can be scrolled; the long name on two lines | How far it scrolls sideways is ours (D-44)                                                                           |
| `10-skeletal-system-selected`      | `12_35`                | The first level of the path marked and the lower levels kept; HIDE not usable; the whole skeleton from behind         | The reference shows a Models section for a system; ours shows it only where the content names a model                |
| `11-row-menu-of-a-system`          | `12_36`                | Hide, Hide others, Fade, Fade others; only Fade can be used; the menu beside its button                               | —                                                                                                                    |
| `12-after-escape`                  | `12_37`                | Menu, tree and selection gone; the view where it was                                                                  | —                                                                                                                    |
| `13-row-under-the-pointer`         | `12_33`, INT-045       | The row under the pointer shows its eye and its menu button                                                           | —                                                                                                                    |
| `14-hidden-rows`                   | INT-056, INT-105, F-29 | Hidden rows grey with a crossed eye; the rows above carry the sign for "shown in part"                                | The sign itself is our own drawing                                                                                   |
| `15-row-menu-of-a-hidden-bone`     | INT-123                | The four entries                                                                                                      | The tick on Hide is ours (D-45)                                                                                      |
| `16-mapped-tab`                    | `00_18`                | The tab exists                                                                                                        | A placeholder (question 3)                                                                                           |
| `17-other-names`                   | `12_28`                | Name and speaker, the heading "Alternative names" in bold, the names as a list with bullets, above their button       | —                                                                                                                    |
| `18-sheet-with-speaker`            | `06_58`                | A structure with one name has the speaker in the place of the menu button                                             | The speaker does not speak yet (Phase 6)                                                                             |
| `19-carpal-bones-path`             | `09_02`                | The path ends at CARPALS; a group has fewer sections than a bone                                                      | —                                                                                                                    |
| `20-hip-bone-path`                 | `11_04`                | The path ends at HIP                                                                                                  | —                                                                                                                    |
| `21-wide-skeletal-system-selected` | `00_05`                | Wide window: the panel on the left, the tree on the right, the skeleton from behind                                   | The reference shows a second menu button and a speaker in the panel (ADD-53, question 6)                             |
| `22-long-list`                     | —                      | —                                                                                                                     | Ours (D-51): nearly every structure listed, the tree at the selected row far down the list                           |

**Found in this comparison and corrected before closing the phase:**

- "No results" stood in the middle of the empty list with much room around it; in the
  reference it stands at the top left.
- The other names had a small heading in capitals and no bullets; in the reference the
  heading is plain and bold, and the names have bullets.
- A row that had been clicked kept its eye and menu button in sight after the pointer had
  left, so two rows showed controls at once. Now only the row under the pointer, the
  selected row, the row the keyboard is on and hidden rows show them.
- **The height of the selection sheet**, which the Phase 1 report had left to this phase.
  Measuring it showed something that matters for every later comparison: the research
  recordings were made on a screen that shows everything a quarter larger (125 %), so a
  size read from a screenshot has to be divided by 1.25 before it is compared with the app
  (ADD-55). Read that way the reference's sheet is about 156 high in four screenshots. Ours
  was 126 and is now 148: more room above the name, larger pictures on the tabs, room under
  their labels, and the first label begins where the name begins.

**The app at the size the reference's window really has.** The same finding means that the
reference's window of 1102 x 866 is, for a page, a window of about 882 x 693. On your
screen a browser window as large as the reference's is that size too. I looked at the app
at 882 x 693 by hand (ADD-56). The path is cut off at its left end as in the reference, the
ten tabs of the femur's sheet just fit, and the tree panel is as in the pictures. One thing
does not fit: **the system bar**. Its thirteen entries need 921 where 810 are free, so
"Integumentary" is out of sight until the bar is scrolled; the reference shows all thirteen
with smaller labels. The system bar is the subject of Phase 3, so I left it as it is
(known issue 9, question 9). The pictures of this report are at 1102 x 866, as the brief
says.

## 5. Status of each research ID

`docs/TRACEABILITY.md`, section 5, has the table with files and tests.

| ID                                | Status              | Note                                                                                                                |
| --------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------- |
| DR-30, F-07 (path)                | done                | Names of regions that were never seen in the path follow the pattern of the ones that were (D-47)                   |
| DR-31, F-08 (tree panel)          | done                | Expansion remembered, eye, menu, scroll to the selection, sideways scroll, list drawn in part                       |
| DR-32, F-09 (search)              | partial             | Done: reduced tree, bold match, other names, Latin name, slips of the keys. Not built on purpose: whole bones first |
|                                   |                     | (question 1) and an emptied field on reopening (question 2). Showing a match of a system that is off: Phase 3       |
| DR-33 (tabs that go on)           | done                | From Phase 0; each tab has its picture now                                                                          |
| F-10 (group row and bone row)     | done                |                                                                                                                     |
| F-11 (selection sheet)            | done                | The pictures of the tabs are our own (D-48)                                                                         |
| F-12 (Description)                | done                | The text is sample text                                                                                             |
| F-13 (other names)                | done                | The speaker is a placeholder until Phase 6                                                                          |
| F-33, DR-26 (Escape, empty space) | done as observed    | One step, where DR-26 asks for two (question 4)                                                                     |
| DR-41 (keyboard)                  | partial             | The tree, its menu and the sheet work by keyboard. Not checked with a screen reader                                 |
| INT-006                           | done                | Tabs of the panel; open rows remembered                                                                             |
| INT-045                           | done                | Eye and menu button on the row under the pointer                                                                    |
| INT-059                           | done                | Live search that keeps the rows above a match                                                                       |
| INT-060, INT-063                  | done                | Group and bone; fewer sections for a group                                                                          |
| INT-096                           | as in the reference | The order of the tree (question 1)                                                                                  |
| INT-102                           | partial             | Rows of a system that is off are grey with a crossed eye. No other system has structures yet                        |
| INT-122                           | done                | The text is kept; typing adds to it; "No results"                                                                   |
| INT-123                           | partial             | The menu and its rules; "Hide others" and "Fade others" come in Phase 3                                             |
| INT-124                           | done                | One Escape for menu, tree and selection; the view stays (ADD-44)                                                    |
| INT-142                           | done                | From Phase 0                                                                                                        |
| INT-143                           | done                | From Phase 0; tested again                                                                                          |
| INT-008, INT-134 (Mapped)         | placeholder         | Question 3                                                                                                          |

## 6. Known issues and limits

1. **The Models section of a system or a group.** The reference shows "Description" and
   "Models" for the Skeletal System and for groups. The app shows a section only where the
   content has something for it, and models are Phase 6.
2. **The floating HIDE and FADE of the sheet** have a menu button beside them in the
   reference. It belongs to Phase 3 with "Hide others" and "Fade others".
3. **The two tabs of the tree** are drawn as tabs in our own look; the reference draws
   them as two halves of one control. Behaviour is the same.
4. **Rows closed by hand during a search** are forgotten when the search text changes.
5. **A long list and "find in page".** The browser's own search finds only the rows that
   are drawn. The search field of the panel finds every structure.
6. **A long list scrolled upwards through rows that were never drawn.** Such rows are
   taken as one line high until they are drawn. Chromium and Firefox hold the rows in view
   still while the two-line rows among them turn out higher; a browser that does not do
   that would show a small step (D-51). Jumps do not depend on it.
7. **The menu of a row may stand for one frame where the menu before it stood**, when a
   second menu button is pressed while a menu is open. Not seen in the test browser; it
   could not be ruled out by reading.
8. **The Latin name is set in italics**; the reference sets it upright. Ours, from Phase 0.
9. **The system bar at 882 x 693**, the size the reference's window has for a page
   (ADD-56): the last of its thirteen entries is out of sight until the bar is scrolled.
   The reference fits all thirteen. From Phase 0; it belongs to the system bar of Phase 3.
10. **`pnpm e2e` takes about 17 minutes** on this machine.

## 7. Not verified

- **Hover with a real mouse.** The test browser moves a pointer; the feel of the eye and
  the menu button appearing was not judged by hand.
- **A scrollbar that takes room.** Tested as logic; the test browser draws none. Seen once
  by hand in the preview window of the development setup, which draws one ten pixels wide:
  the name of a selected deep row and its two buttons stood clear of it.
- **The Menu key** and the browser's own menu after it, in Chromium on a real keyboard and
  in Firefox and Safari.
- **Escape during text composition** in Safari, and Escape on an open list of choices in
  Firefox. Both are tested as logic only.
- **A screen reader** in the tree, on the results line and in a long list.
- **Touch.** Rows are higher for a finger; none of it was tried on a touch screen.
- **A long list handled roughly.** A fast fling or a drag of the scrollbar can pass the 700
  pixels of rows that are kept drawn above and below the part in view; for a moment an
  empty stretch could show before the rows are drawn. Not tried. Neither were row heights
  that are not whole pixels, as under the zoom of the browser.
- **The Tab key into a long list in other browsers.** The correction counts on the tree's
  own jump coming before the browser's glide, or taking its place. Seen in Chromium.
- **Browsers other than Chromium.**
- **The reference itself.** It was not opened in this phase. Where the screenshots leave a
  doubt, it is a question in section 11.

## 8. Performance — what was measured and what it is worth

Measured with `pnpm measure` on this development laptop (2 cores, 6 GB RAM, integrated
graphics), headless Chromium 161, window 1102 x 866, production bundle from a local server.
One keystroke, the letter "t", lists 969 rows: nearly every structure. Three rounds each;
the table gives the middle one and the range. The files are
`docs/measurements/tree-software.json` and `tree-hardware.json`; the numbers from before
the list was drawn in part are kept in `tree-drawn-whole-*.json`. The date in the files is
counted in world time, so it reads 24 December.

|                                              | Graphics chip of this machine | Software renderer (used by the tests) |
| -------------------------------------------- | ----------------------------- | ------------------------------------- |
| Every row drawn (before): list after the key | 0.55 s (0.53 – 0.81)          | 1.60 s (1.23 – 1.66)                  |
| — longest time the page did not answer       | 0.28 s                        | 0.97 s                                |
| — field emptied again                        | 0.09 s                        | 0.32 s                                |
| Drawn in part (now): list after the key      | 0.05 s (0.05 – 0.26)          | 0.17 s (0.15 – 0.27)                  |
| — longest time the page did not answer       | none over 0.05 s              | 0.10 s                                |
| — field emptied again                        | 0.03 s                        | 0.03 s                                |
| — rows in the page                           | 40 of 969                     | 40 of 969                             |
| — a click on a row until it is selected      | 0.03 s (one reading)          | 0.13 s (one reading)                  |

Drawn in part, the long list appears about ten times sooner, and the page no longer stops
answering for up to a second while it is built. A click on a row was 0.06 and 0.07 seconds
before; the two new readings (one each) lie on either side of that and say only that
selecting in a long list has not become slow.

The numbers show the order of magnitude on one slow machine, nothing more. The brief sets
no target for the search; its targets for the 3D view were not measured again in this
phase, and section 8 of the Phase 1 report still says what they are worth.

## 9. What to check by hand

```powershell
pnpm dev
```

Open <http://localhost:5173>, or the live site.

1. Open the Anatomy Tree: the cursor is in the search field. Type "femur": the tree shrinks
   to the matches, and "Femur" is bold.
2. Choose "Femur (Left)": the row goes to the top, the path shows where it is, and the
   sheet shows "(Femur)" under the name. Close the panel and open it again: "femur" is
   still there. Empty the field: the tree is as it was before.
3. Put the pointer on a row: an eye and a button with three dots appear behind the name.
   Click the eye: the bone disappears, the row turns grey and keeps a crossed eye. Click
   again.
4. Open the menu of a row and choose Fade. Open it again: Fade has a tick.
5. Choose "Skeletal System" in the tree: the skeleton turns its back, the first step of
   the path is marked and the lower steps stay. Open the menu of the row and press Escape:
   menu, tree and selection close together and the view stays.
6. Type "t" in the search field: the list is long. Scroll it with the wheel and with the
   scrollbar, press End and Home in it, choose a row far down, close the panel and open it
   again. Nothing should jump or stay empty.
7. With the tree open, use only the keyboard: arrow keys, Home, End, type the beginning of
   a name, Enter, the Menu key or Shift+F10.
8. Select the thigh bone and press the button beside its name: "Thigh Bone" is listed
   under "Alternative names". Click on empty space: the list and the selection close.
9. Search for "kneecap", "caput femoris" and "humerous": another name, the Latin name and
   a slip of the keys all find their bone.
10. Compare each of these with the reference while it still runs, above all 1, 3 and 5.

## 10. Our designs (not observed) — please confirm or change

Details are in `docs/DECISIONS.md`.

| ID   | Design                                                                                                                                   |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| D-44 | Sideways, the tree scrolls only as far as the name of the selected row needs; opening a row never scrolls                                |
| D-44 | A selection in the 3D view does not open the rows above it in the tree (question 7)                                                      |
| D-45 | Hide and Fade of a row are switches with a tick                                                                                          |
| D-45 | The eye of a group that is shown in part shows its hidden members; the sign is an eye with a broken line                                 |
| D-45 | The eye of a system row does nothing and says so (question 5)                                                                            |
| D-45 | Keyboard in the tree: Menu key and Shift+F10 open the row menu; typing a name goes to its row; a click on the eye keeps the keyboard     |
| D-46 | Search by other names and by the Latin name, with the name that was found shown under the row                                            |
| D-46 | After a slip of the keys the closest names are listed, under a line that says so                                                         |
| D-46 | Escape empties the search field first                                                                                                    |
| D-47 | Regions that were never seen in the path lose "Bones of" and their side                                                                  |
| D-48 | The pictures of the tabs; the speaker that says it is planned                                                                            |
| D-49 | The Mapped tab as a placeholder                                                                                                          |
| D-50 | Escape closes every side panel and popover, not only the tree; only on the model page; not while a dialog or an input method has the key |
| D-51 | A list of more than 100 rows is drawn only around the part in view                                                                       |

## 11. Questions for you

1. **Order of search results.** The reference shows the tree reduced to the matches, so a
   facet that is named after a bone can come before the bone ("cuboid"). The brief calls
   that a flaw and asks for whole bones first. I kept the order of the reference. Do you
   want the sorted list instead? It would be a different screen from the reference's.
2. **The search text on reopening.** The reference keeps it, and typing adds to it
   ("femurfemur"). The brief asks to empty the field or to offer the old text. I kept the
   reference's behaviour. Keep it, or empty the field?
3. **The Mapped tab.** The research could not tell what it lists. What should it show? If
   you can open it in the reference and send a recording or a picture, I will follow that.
4. **Escape.** One press closes menu, tree and selection, as observed. The requirements
   (DR-26) ask for two presses: menus first, the selection second. Keep one?
5. **The eye of a system row** (Skeletal System and the other ten). It was never recorded.
   For now it does nothing and says that systems are switched in the system bar. What
   should it do?
6. **The wide window.** The reference shows a second menu button and a speaker in the
   panel on the left (ADD-53); what that button opens was never recorded. The app shows
   one of the two, as in the narrow window.
7. **A click on a bone in the 3D view while the tree is open.** Should the tree open the
   rows above that bone and scroll to it? The reference was not seen in that situation.
   For now the tree stays as it is.
8. **A click on the menu button of a row that is not selected.** One early note says it
   selected the row; later recordings show the row selected first (ADD-54). The app opens
   the menu and selects nothing.
9. **The size to compare at.** The brief asks for pictures at 1102 x 866. The recordings
   were made on a screen set to 125 %, so the reference's window of that size is about
   882 x 693 for a page (ADD-55, ADD-56). Shall I take the pictures at 882 x 693 from now
   on, or at both sizes? And shall the system bar be made to fit that size in Phase 3, as
   the reference's does?
10. **While the reference still runs** (its trial showed three days on 24 December): points
    11 and 12 of section C of `docs/RESEARCH_ADDENDUM.md` list what a short look, or a
    short recording by you, would settle for this phase and the next. If you are at the
    machine and allow it, I can look myself.
11. The questions of the earlier reports are still open: `docs/PHASE_1_REPORT.md`
    (section 11) and `docs/SKELETON_MODEL_REPORT.md` (section 12).

## 12. Next

Phase 3: visibility and system layers — the system bar with its layer steps, Hide and Fade
for the selection with Undo, "Hide others" and "Fade others", showing a structure of a
system that is switched off, and the drawing order of faded structures. I wait for your
"go".
