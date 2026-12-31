# Phase 7 proposal: quizzes

Status: **approved** by the owner on 30 December 2026 ("Build it") and built; see
`docs/PHASE_7_REPORT.md`.

The brief asked for the question screens to be proposed before they were built, because nobody has
seen them in the reference. The demo to click through is in `docs/proposals/phase-7/index.html`:
open it in a browser. Its pictures are of our own model.

## What was seen in the reference, and will be followed

| Seen                                                                                                                                 | Source                |
| ------------------------------------------------------------------------------------------------------------------------------------ | --------------------- |
| The model at the left, a panel over about a third of the window at the right                                                         | INT-132, `13_17`      |
| The start panel: "Start Quiz" and a cross, how far one is (0/8), title, level, a round start button, Description, Objectives, author | INT-132, `13_17`      |
| Quizzes as cards with "Quiz" and the level, in the library under Content and in the search                                           | INT-131, 133, `13_16` |
| A "New Quiz" card in front of them; what it opens was not seen                                                                       | INT-133, `13_22`      |
| A tab for questions in the search                                                                                                    | INT-131, ADD-103      |

## Our design (not observed)

**Four kinds of question**, eight to a quiz:

1. **Find it.** "Find the clavicle." One clicks the bone on the model, which can be turned and
   zoomed. Left and right both count unless the question names a side. A click on a joint surface
   counts for its bone.
2. **Name it.** A bone is marked on the model; four names to choose from.
3. **Name the place.** The same for a part, a surface or a landmark of one bone.
4. **Choose.** A written question with one right answer.

**One question.** Nothing gives the name away: no path, no sheet, no tree, no search. An answer
can be changed until "Check"; "Skip" goes on without one. After "Check" the right bone is green, a
wrong one red, both are named in the panel, and one or two sentences say why. Never by colour
alone. Home brings back the view the question began with.

**The end.** How many were right, and the list of the questions; a click shows one again. Then
Try again, Only the wrong ones, or Back to the library.

**The model** is set aside when a quiz begins, with its view, what is hidden and what is written on
it, and comes back as it was. Nothing in a quiz is a step for Undo.

**Results** (the last and the best of each quiz) stay in the browser of the device, like the saved
screens. Nothing is sent anywhere.

**New Quiz** puts a quiz together from a part of the body, the kinds of question and their
number. Writing one's own questions is not part of this phase.

## The first ten quizzes

| Quiz                            | Level        | Mostly           |
| ------------------------------- | ------------ | ---------------- |
| The Skull                       | Beginner     | Find it, Name it |
| The Vertebral Column            | Beginner     | Find it, Name it |
| The Rib Cage                    | Beginner     | Find it, Name it |
| The Shoulder and the Arm        | Beginner     | Find it, Choose  |
| The Pelvis and the Thigh        | Beginner     | Find it, Choose  |
| The Carpal Bones                | Intermediate | Name it          |
| The Hand                        | Intermediate | Find it, Name it |
| The Leg and the Foot            | Intermediate | Find it, Name it |
| Landmarks of the Long Bones     | Advanced     | Name the place   |
| Sutures and Points of the Skull | Advanced     | Name the place   |

"Name the place" is limited to the bones whose places have been written so far: femur, humerus,
sternum, patella, frontal and parietal bone.

## Limits

- The questions and explanations are written by us and are **not checked by an anatomist**. They
  stay marked as samples until somebody has.
- One look at a quiz in the reference, from the first question to the result, would take the place
  of this design wherever the two differ (hard rule 6).
