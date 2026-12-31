# Phase 7 report — Quizzes

Date: 2026-12-31 · App version 0.1.0 · Status: **built and verified**

You saw the question screens as a demo first (`docs/PHASE_7_PROPOSAL.md`) and answered "Build it".

## 1. Summary

- **Ten quizzes** of eight questions each, from the skull to the foot, in the Library under
  Content and in the search.
- **Four kinds of question:** find a bone by clicking it on the model, name a marked bone, name a
  marked place on a bone, and choose one of several written answers.
- You can change your answer until you press **Check**. Then right is green and wrong is red, each
  with a sign and a word, and a sentence explains it. A wrong answer turns the model to the right
  bone.
- **The result** shows the score and a list of the questions; a click shows one again. You can try
  again, or only the wrong ones.
- **New Quiz** puts a quiz together from a part of the body, the kinds of question and their
  number.
- The model you were looking at is set aside during a quiz and comes back as it was.

**The most important limits:**

- **No anatomist has checked the questions.** They are our own and marked as samples in the app.
- "Name the place" only works for the bones whose places we have described: femur, humerus,
  sternum, patella, frontal and parietal bone.
- You cannot write questions of your own yet, only choose what a new quiz is made of.
- Your results stay in the browser of this computer.

## 2. What was built

| Area              | What exists now                                                                                                                                            |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start panel       | 0/8, title, level, a round start button, description, objectives, author, and your last and best result (D-87, D-88)                                       |
| Questions         | The model at the left, the question at the right; in a narrow window below it. A hint, Skip, Check, Next. Nothing on the screen gives the name away (D-87) |
| Without a mouse   | Every answer by keyboard; two buttons go through the bones for "Find it" (D-87)                                                                            |
| Result            | Score, list, one question again, Try again, Only the wrong ones, Back to the library. The bones of the round are coloured on the model (D-87)              |
| Library           | A card for each quiz with your best result, the card New Quiz in front, and a menu that deletes a quiz of yours (D-88, D-89)                               |
| Search and Hub    | Two more tabs, Questions and Quizzes; a question found there is asked alone; quizzes appear in Recents (D-87)                                              |
| New Quiz          | Seven parts of the body, a title, the kinds of question, their number (D-89)                                                                               |
| Checks of content | Names that do not exist, two answers with one name, and marks that cannot be seen are found by tests (`docs/CONTENT_SPEC.md`, section 4)                   |

## 3. Verification

Run one after another on 30 and 31 December.

| Check                                        | Result                                                                                   |
| -------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Lint, types, `content:check`, `assets:check` | passed                                                                                   |
| Unit and component tests                     | 744 of 745 passed; the file with the failed test was corrected and passed when run again |
| `pnpm build`                                 | passed                                                                                   |
| `pnpm pictures`                              | the ten pictures of the quizzes taken                                                    |
| `pnpm screenshots phase7`                    | all 30 taken                                                                             |
| Browser tests, one file after another        | all 117 passed, 114 of them at the first run; the other three are explained below        |

The app was not changed after the browser tests. Three of the 117 failed at first, none of
them because of a fault in the app:

- **A quiz leaves the model as it was** ran out of time while the laptop was on battery and busy
  with other work. Unchanged, it passed on mains power.
- **Saving a view with its picture** still expected a library without quizzes. The test was
  corrected.
- **Playing a video** failed twice. The sample clip lasts four seconds; on this machine it can be
  over before the test presses Pause, and the button then says Play, as it should. The clip goes
  round in the test now, which passed six times out of six.

What the tests and looking at the running app found, and what was done:

- **After a wrong answer the model turned to a bone that was not there.** In a quiz that shows one
  leg it turned to the bone of the other side. Found by a test that counts the pixels of the bone
  in question; corrected.
- Two points of the skull, bregma and asterion, were too small to see in the whole skull. Their
  questions show the bone alone now.
- The mark of the glabella lay in the wrong place. Corrected.
- After opening a quiz from the library, the keyboard was not on the start button. Corrected.
- **Back in the browser** left the quiz, but the library then stood on its first shelf instead of
  the one the quiz was on. The shelf is part of the address now.
- **In a small window** an answer chosen with the keyboard could lie out of sight under the
  buttons, the explanation as well, and nothing showed that a fourth answer was there. The panel
  scrolls to them now, and what goes on under the buttons fades out.

## 4. Pictures compared with the reference

Taken with `pnpm screenshots phase7` at 1102 x 866, at 882 x 693 and at the size of a phone
(`docs/screenshots/phase7`). Only the start panel, the search tabs and the card New Quiz were ever
seen in the reference; everything after the start button has nothing to be compared with.

| Picture                  | Note             | Same                                                                                                                 | Different                                                                          |
| ------------------------ | ---------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `01-library`             | INT-133, ADD-105 | A card New Quiz in front, the quizzes after it, six cards to a row (five in the small window), the level on the card | Our own pictures; your best result on the card is ours                             |
| `02-new-quiz`            | -                | -                                                                                                                    | Never seen: our design                                                             |
| `03-start`               | INT-132, F-40    | 0/8, title, level, the round start button, Description, Objectives, author; the cross leads back to the library      | The model stands beside the panel; "Your best result" and the sample note are ours |
| `04` to `09`, `10-place` | -                | -                                                                                                                    | Never seen: our design, approved as a demo                                         |
| `phone-01` to `phone-10` | -                | -                                                                                                                    | The reference was only seen on a computer                                          |

## 5. Status of each research ID

| ID                     | Status                                                                              |
| ---------------------- | ----------------------------------------------------------------------------------- |
| F-40, INT-132          | **done**: the start panel as observed, the questions as our design                  |
| DR-39                  | **done** for ten quizzes of our own; **not checked** by an anatomist                |
| F-39, INT-131, ADD-103 | **done**: Questions and Quizzes in the search                                       |
| F-41, INT-133, ADD-105 | **done**: quizzes and New Quiz in the library; what New Quiz asks for is our design |
| ADD-107                | **done**: a quiz in Recents                                                         |

The full list is in `docs/TRACEABILITY.md`, section 10.

## 6. Known issues and limits

- **The questions are sample questions.** They need a specialist before a release.
- The three ossicles of the ear and the palatine bone are never asked for on the model: they
  cannot be seen well enough from outside.
- A round that is left in the middle is not kept.
- The level of a quiz is our own estimate.

## 7. Not verified

- Other browsers than Chromium, a real tablet, a real phone.
- A screen reader. The names and roles are tested by a program, not by ear.
- Whether the questions are good for learning. That needs people who learn with them.

## 8. What to check by hand

1. **Library → Content → The Skull**, start it, and answer one question wrong on purpose.
2. In a question "Find it", turn the model and press **Home**.
3. Finish a quiz, click a question in the list, then **Only the wrong ones**.
4. **New Quiz**: the hand, only "Find it".
5. **Search** for "femur" and open the tab **Questions**.
6. Hide a few bones, do a quiz, leave it: is the model as you left it?

## 9. Our designs (not observed) — please confirm or change

- The questions, the answer and the result (D-87); you approved them as a demo.
- A question found by the search is asked alone (D-87).
- The last and the best result, kept on this device (D-88).
- What New Quiz asks for (D-89).

## 10. Questions for you

1. **Who checks the questions?** Do you know somebody who teaches anatomy?
2. **Questions of your own:** shall New Quiz let you write them?
3. The open questions of the earlier reports still stand.

## 11. Next

Phase 8, the muscular system. You asked me to go straight on with it. It begins with a list of
what will be built and what is not certain yet.
