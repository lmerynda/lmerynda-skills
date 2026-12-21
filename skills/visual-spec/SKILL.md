---
name: visual-spec
description: "Write a feature's spec, plan or explanation as an HTML page whose visuals carry the understanding: the real screen in each state, a flow to step through, data moving, options side by side, a control that shows what a value does. Use when a feature is being specced, planned or designed, when the user asks for a spec, a plan page or an explainer, or when parts, states or steps would be clearer seen than read. Not for a question that a sentence or a small table answers."
---

# Visual spec

After one minute with the page, the reader understands the feature better than after reading the same content as text. That is the bar for every choice below. A visual earns its place by showing something that text makes the reader imagine.

## 1. Know the feature

Read the code, docs and tests the feature touches before you draw anything. Write a notes file beside the page (not published) with:

- **Reader's questions**: the 8 to 12 things the reader has to understand or decide, most important first. Always among them: what changes compared with today, what disappears, what goes wrong and what the user then sees, which limits apply and who wins when two things happen at once, what must be in place and what it costs before it ships, what is still open. Write the one-line answer under each.
- **Facts**: each with its `file:line`. Real screen text, field names, example data from fixtures or seeds, limits and timings from config.
- **Consequences**: walk the feature through once as its user and once as its data, and write down what surprises you: work lost, a dead end, a promise the code does not keep. These are what the reader most needs to see.
- **Status of each claim**: exists today, proposed by this spec, open, or not known. Never fill a gap with a plausible number or name. A measured figure (a recorded test, a log) beats a calculated one, and a calculated one says so beside the number, not in a footnote.

Run the **architect** skill first when the shape of the feature is not settled. A page about an unsettled design shows the candidates.

## 2. Choose what to show

Give each question the form that answers it:

| the reader has to see | show |
|---|---|
| what changes on screen | the real screen before and after, rebuilt at real size with its own colors, type and words |
| what a screen does in each case | the same screen in every state, with a switch between them or all in a row |
| what happens in what order, and who does it | lanes over time, stepped through, with what each party holds after each step |
| when something happens | a true-to-scale timeline; two outcomes on the same time axis when they differ |
| how data is shaped and where it lives | one real record at each place it passes, with the fields that change marked |
| which situations lead where | a state map with the normal path straight and the exceptions branching off; the **statechart** skill when it must be proven |
| what a value or rule does | a control that recomputes the result on real data, using the code's own formula |
| which option to pick | the options on the same example, side by side, with the difference marked |
| what gets touched | the few files or parts involved and what changes in each; the **map-repo** skill for a whole repository |
| quantities | a chart, by the **dataviz** skill where the harness has one |

- One visual is the centre: it answers the most important question and could not exist in markdown. It comes first, large, and reads without a click, with the proposed state drawn beside today's. Spend most of the work there.
- A browser on a 2K screen shows about 1,300 px of height, so the centre visual ends above that. The first screen answers the first half of the questions and the second screen the rest, each in one line or one mark on a visual. A centre visual with its answers scattered below loses to a plain document, because the reader stops before reaching them. Everything after the second screen is depth: options in full, exact texts, edge cases.
- Several questions on one picture beat several pictures: the state map can also carry the timing, the screen can also carry the open decision, the failure and its message sit on the step where it fails.
- Text is the label on a visual, next to the thing it explains. A paragraph no visual needs is cut or becomes a visual. No sentence repeats what the picture shows. Past about 1,500 words the page is a document again: cut, or fold what only the builder needs (files, tests, sources) into one closed section at the end. Behavior never goes in there: a limit, a race or an edge case is part of the feature.
- Name people by their role (the shopper, the pilot, the owner), never "I" or "you" for more than one of them.
- Mark the status of claims in the picture itself, one consistent way (for example solid for today, dashed for proposed), with the key where it is first used.
- Put each open decision where it matters in the visuals, and list them all once near the top with links. Each has the options, what each leads to, and the one you suggest.

## 3. Give it its own form

Take the look from the feature: the product's palette, type, shapes and objects, read from its own theme files. The layout follows from the centre visual. Look at the project's earlier specs and do not reuse their layout. Follow the **frontend-design** skill for the craft and for the generic looks to avoid. No rows of equal cards, icon bullets, hero banners or numbered section headings by habit.

## 4. Build

- One `.html` file, or a folder with `index.html` and its assets by relative path. Nothing loads from the internet.
- Works at 2560 px wide and at 412 px. At 2K, use the width: the visual large, its notes beside it. On the phone, draw it again for the narrow shape (lanes become a vertical list, side by side becomes stacked) instead of shrinking it. Text is at least 13 px at 2K and 12 px on the phone after scaling.
- Follows the reader's light or dark setting. Put colors in variables, mock screens included if the product has both themes.
- Everything that matters is visible at rest. Clicking adds depth; it never hides the main point, the proposed state or an open decision. A stepper starts on its most telling step and shows where it is. A slider or switch shows, without being touched, what its other positions lead to.
- Draw diagrams in HTML and CSS or inline SVG, from data in the page's script where parts repeat, so that an update is a change of data.
- Controls work by keyboard and touch. Motion only shows a change the reader caused, and respects reduced motion.
- The `<title>` names the feature. The date and the commit the facts were read from are on the page.

## 5. Look at it

Run the check, with a `--state` for every step, option and value a reader can reach:

```sh
node <skill dir>/scripts/look.mjs <page> --out <folder outside the repo> --state "step3=document.querySelector('#next').click()"
```

It shoots every screen at 2K and phone width in light and dark, and lists cut, covered, small, faint and colliding text, sideways scrolling, script errors and outside requests. Fix all of them. Then open the pictures, all of them, and fix what the check cannot see: a cramped label, an arrow to the wrong place, an empty half screen, lines that cross and cannot be followed, a phone version that lost the point or takes more than about 12 screens.

Then test the reading. Give the first two 2K pictures and the reader's questions, without your answers, to a fresh agent that has not seen the feature, and nothing else. Ask for an answer or "not shown", and for what was hard to read. Every wrong or missing answer is a fault of the page: put the answer on a visual the reader already looks at, and test again with another fresh agent. If you cannot start one, compare the two pictures with your list yourself, question by question. Check every number, name and quote on the page against your facts once more.

## 6. Publish and keep it true

Publish with spec-host, the local page server: its index page, http://127.0.0.1:5195/, shows the exact command under "Add a spec", and the command prints the PC link and the phone link. Its README, "What a spec may use", has the limits. Open the published address to check it. When spec-host does not answer, give the file path and say so.

The reply is the link for this PC, the link for the phone, one sentence on what the page shows, and the open decisions. Do not retell the page.

The page is the spec, so it changes with the feature: when a decision falls or the code moves, edit the same page and publish it under the same name, in the same piece of work. A settled decision becomes part of the design and leaves the open list. The page always describes the latest state; its history is in the change log at the bottom, one dated line per change.
