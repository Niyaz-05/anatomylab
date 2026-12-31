# Phase 5 report — Tools: labels, cut, pen, text box, sketch, import

Date: 2026-12-28 · App version 0.1.0 · Status: **built and verified**

You gave the "go" for this phase on the night of 27 December. The brief says to ask you before
Fracture, Growth, Spurs and Pain are built; you were asleep, so they are not built, and
question 1 asks for them.

## 1. Summary

You can now write, draw and cut on the model.

- **Labels.** A click on a bone puts a card with its English and Latin name beside it, with a
  line to the place you clicked. Two buttons choose the side of the card. A label belongs to
  the view it was made in: turn the model and the cards go dim; click one and its view is back.
- **Cut.** Draw a line across a bone and press the scissors on the side to take away. Two
  lines take out the piece between them, a loop takes out what is inside it. Either one bone
  is cut or everything the line crosses. The cut face is closed.
- **Pen.** In 2D the line stays on the screen, in 3D it lies on the bone and turns with it. Six
  colours, four widths and a slider for how strongly the line covers.
- **Textbox and Sketch.** A box for text with headings, colours, lists, bold, italic and
  underline, and a dark pad to draw on. Both can be moved and resized.
- **Import.** A GLB or OBJ file of your own is shown beside the body. It never leaves your
  computer.
- **Undo works for all of it**, also after you have left the tool.

**The most important limits:** drawing and cutting need a mouse, a pen or a finger; they cannot
be done from the keyboard. The face of a cut is one flat colour, as in the reference, and does
not show the inside of the bone.

How the reference was used: a recording of the research (ADD-85 to ADD-89) and a look on 28
December through its normal interface, which you allowed (ADD-90 to ADD-97). Store, Settings
and the account were not opened, nothing was saved and no picture was kept. Nothing of it was
copied.

## 2. What was built

| Area               | What exists now                                                                                                                                                                                                                        |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frame of a tool    | A banner over the whole width with the instruction, DONE and the clearing words; the list of the tools in place of the side bar; round buttons for the ways of the tool. The picture does not move when a tool is taken or left (D-72) |
| Labels             | Cards beside the point, on the left or the right; the last one bright with a cross; clear all; dim in another view; the description inside the card after DONE (D-73)                                                                  |
| Cut                | Line, two lines, loop; one structure or everything; the structure under the line is marked while you draw. Cuts count as hidden: the badge of the system, "Show hidden", "Clear all cuts". Clicks go through what was cut away (D-74)  |
| Pen                | 2D and 3D, with the colour overlay (D-75)                                                                                                                                                                                              |
| Textbox and Sketch | Boxes with four grips, a bin and a handle; formats in the banner; an eraser for the pad (D-76)                                                                                                                                         |
| Import             | GLB and OBJ up to 60 MB, with a slider for the size, one for the turn and a bin. A file that asks for something from the internet is refused (D-77)                                                                                    |
| Moving the view    | In a tool the main button of the mouse belongs to the tool. The wheel, the right button, two fingers and the arrow keys still move the view (D-72)                                                                                     |

## 3. Verification

Run one after another on 28 December, on the final state.

| Check                                                                  | Result                        |
| ---------------------------------------------------------------------- | ----------------------------- |
| `pnpm verify` (types, lint, unit and component tests, content, assets) | passed: 662 tests in 50 files |
| `pnpm build`                                                           | passed                        |
| `pnpm screenshots phase5`                                              | 12 of 12 passed               |
| `pnpm e2e`, all of it                                                  | 94 of 95 passed; see below    |

The one test that failed was itself out of date: it still expected the Labels tool to be
switched off, as it was before this phase. It was corrected and its file run again: 10 of 10
passed. The app was not changed after the full run.

This full browser run also covers the last two corrections of Phase 4, as the Phase 4 report
promised.

New automatic tests: nine in the browser (`e2e/tools.spec.ts`), one more in the accessibility
tests, the tools as a component test (`src/app/tools.test.tsx`), and the geometry of the cuts,
the labels, the text and the import as unit tests.

What the first browser runs found, and what was done:

- A 3D stroke that set out beside a bone drew nothing. It begins now where the pen meets the
  bone.
- An imported file of a metre stood behind the list of the tools. It is made smaller and
  stands nearer now.
- Ink on a bone was paler than the colour that was chosen. Corrected.
- Two names of buttons and the size of the grips of a text box failed the accessibility
  check. Corrected.
- The pictures showed text lists without their dots, a bin that was pushed out of its row, and
  cards and boxes that ran under the list of the tools in a small window. Corrected.

## 4. Pictures compared with the reference

Taken with `pnpm screenshots phase5` at 1102 x 866 and at 882 x 693 (`docs/screenshots/phase5`).

| Our picture                  | Compared with                    | What we see                                                                                      |
| ---------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------ |
| `01` Tools panel             | `00_06`, `13_01`                 | Same four groups and ten tools. Ours are dimmed where nothing is built yet                       |
| `02` to `04` Labels          | recording 13, ADD-86, ADD-90, 91 | Same frame, same places of the cards. Our colour of the banner is our own                        |
| `05` to `07` Cut with a line | recording 13, ADD-87, ADD-92, 93 | Same: broken line, two scissors, the structure marked, a flat reddish face, the badge after DONE |
| `08`, `09` Loop              | ADD-92                           | Same: a hole through everything                                                                  |
| `10`, `11` Pen               | recording 13, ADD-88, ADD-94     | Same frame and overlay, our own colours                                                          |
| `12` to `14` Textbox, Sketch | ADD-95, ADD-96                   | Same behaviour. In a small window our box covers a part of the chest until it is moved           |
| `15`, `16` Import            | —                                | Our design; nothing could be seen in the reference (ADD-97)                                      |

The observations ADD-90 to ADD-97 are written notes. No picture of the reference was kept, so
that comparison is with the notes and not picture beside picture.

## 5. Status of each research ID

| ID                                                   | Status                                                                                          |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| F-34, DR-36, INT-126, INT-127                        | **done**                                                                                        |
| F-35, DR-21, INT-128                                 | **done**; the inside of a cut bone is one colour                                                |
| F-37, DR-37, INT-130                                 | **done**                                                                                        |
| F-38a (Textbox, Sketch)                              | **done**                                                                                        |
| F-38c (Import)                                       | **done** as our design                                                                          |
| F-36, INT-129, F-38b (Fracture, Growth, Spurs, Pain) | **not built**; question 1                                                                       |
| DR-41 (keyboard)                                     | **partial**: labels, texts, sizes and import work from the keyboard; drawing and cutting do not |

The full list is in `docs/TRACEABILITY.md`, section 8.

## 6. Known issues and limits

- **No keyboard way to draw or to cut.**
- **What you write and draw is gone after a reload.** Saving a view comes with Phase 6 (Save
  Screen). Imported files are never kept.
- **The study modes show the whole bone**, without its cuts.
- **OBJ files come without their material file**: they are shown in one plain colour.
- **A 2D line belongs to the screen**, not to the bone: turn the model and it stays where it
  is. The reference does the same (ADD-94).

## 7. Not verified

- A real graphics chip: the tests draw in software. How smooth a 3D line or a cut feels was
  not measured.
- Drawing with a finger or a pen on a real tablet, and other browsers than Chromium.
- Large files of your own: the tests import small shapes made for the purpose.
- A screen reader. The names and roles are tested by a program, not by ear.

## 8. What to check by hand

1. **Tools → Labels**: label the skull, the sternum and a thigh bone, then turn the model with
   the right button of the mouse. Click a dim card.
2. **Cut**: draw a line across the left thigh, press the lower scissors, press DONE. Then open
   **Skeletal** in the bar at the bottom and press "Show hidden".
3. **Cut → loop** with the pile of sheets at the bottom left: draw a loop on the chest.
4. **Pen → 3D**: draw on the skull and turn it.
5. **Textbox**: write a heading and a list. Press DONE and double-click the box.
6. **Import**: a GLB or OBJ file of your own.
7. Compare all of it with the reference and say what looks different.

## 9. Our designs (not observed) — please confirm or change

- In a tool the view is moved with the wheel, the right button, two fingers or the arrow keys
  (D-72).
- Enter labels the structure in the middle of the view (D-73).
- A loop with one structure takes the front-most one (D-74).
- A line that waits for its scissors goes when the view moves (D-74).
- The slider of the pen is how strongly the line covers (D-75).
- An empty box is used again; a handle moves a box; pasted text loses its old formats (D-76).
- Everything about Import (D-77).

## 10. Questions for you

1. **Fracture, Growth, Spurs and Pain.** The brief says to ask you first. From the short look
   (ADD-97): _Pain_ puts a soft red glow on the place you click, with a round spot or a brush
   and a slow pulse; _Growth_ and _Spurs_ are drawn over the bone, but what they leave there
   was not seen well; for _Fracture_ no change was seen on the bone. Pain could be built from
   what is known. For the other three I need a close recording of the bone, or your
   description. Which of them do you want, and in what order?
2. **Import.** Is it right that it takes a 3D model? In the reference the sign is a camera,
   so it may bring in a picture there.
3. **Moving the view in a tool.** Is the right button of the mouse right for you?
4. The open questions of the earlier reports still stand. None of them stops the next phase.

## 11. Next

Phase 6: the models picker, a first detailed model, videos, pronunciation, the search over
everything, the library, Save Screen and the Hub. You gave the "go" for it in the same message.
