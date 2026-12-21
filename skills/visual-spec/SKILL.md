---
name: visual-spec
description: "Think a feature through with the user on an HTML page: first the big picture alone (what it is, whether to build it, what changes for the person, its main parts and how they work together, the choices that set its direction), then, once the user confirms it, the details, each on the part it belongs to. Use when a feature is being specced, planned or designed, when the user asks for a spec, a plan page or an explainer, or when parts, states or steps would be clearer seen than read. Not for a question that a sentence or a small table answers."
---

# Visual spec

The page is where the user thinks about a feature. It grows in two levels, on one address:

1. **The big picture**, published alone. The user judges whether the idea is right.
2. **The details**, only after that yes, each attached to the part of the big picture it belongs to.

A wrong idea then costs one picture instead of a whole spec. The big picture has done its job when the user can see what is wrong with the idea, and every detail on it stands in the way.

## 1. Know the feature

Read the code, docs and tests it touches first: the big picture is simple, and still has to be true. Keep a notes file beside the page (not published):

- **The idea**, in five lines, before you draw: the problem and who has it; what the feature is; how it works overall; what changes for that person; what it rests on that nobody has shown yet. If a line will not come, read on, or settle it with the user (the **grilling** skill).
- **Facts**, each with its `file:line` and marked as existing, proposed, open or not known. Never fill a gap with a plausible number or name.
- **One real record**: before you draw, take one from the repo or its data, whole and as it is: a stored row, a recording, a fixture, an example in the docs. Write down what the request takes for granted about it, carry it through the idea to the end, and ask what goes wrong with exactly this one. The page is drawn with it. If you find none, the idea is untried on real data, and that is a finding.
- **Consequences**: walk the feature through as its user, first exactly as it was asked for. Compare where that person ends up with where they are today: do they already have it, or are they worse off? Write down what surprises you: work lost, a promise the code does not keep, a case where the feature does not help.
- **The work**: what has to be new or changed for the version you suggest, what stays, and which piece is the hard one, all read from the code. Nobody has measured hours or days, so there are none.
- **Your recommendation**: build it as asked, build it changed, or do not build it, and the one fact that decides it.
- **Details for level 2**, sorted by part: limits, races, messages, edge cases, exact values, files.

One question decides where a finding goes: **would the user change or drop the idea because of it?** If yes, the big picture shows the consequence without its mechanics ("in a fight the ship is lost before the pilot is back", not the damage per second). If no, it waits in the notes.

## 2. Draw the big picture

It shows these and nothing else:

- **What the feature is**, for whom and against which problem, in a sentence or two.
- **What you recommend**, directly under it and as easy to see, in one line: build it, build it changed and how, or do not build it and what serves the person instead; then, in one sentence, what decides it. A sound idea gets a plain "build it". What a careful builder would add anyway is no change: it is drawn on its part.
- **How much work it is**, in one line under that, in plain words: what is new, what stays, what is hard.
- **What changes for that person**: one telling moment, and what they have at the end of it. Today and proposed stand next to each other in the same form, the same things in the same order, so that the gain, or a missing gain, is the first difference seen. Cut a real screen down to the region that carries the change, close enough that its text can be read; grey boxes in its place have to be decoded.
- **The main parts and how they work together**: three to six, in the user's words, with the normal path through them. What is new to that person looks different from what they have today, also when its code already exists; a screen with anything new on it is not "today". Name them on the centre picture; a second drawing or list of the parts only repeats it.
- **What could overturn it**: an unproven assumption, a case it does not help, something it takes away. Draw it on the part where it bites, as visible as what speaks for the idea.
- **The harm, only when the request as worded defeats its own purpose**: the person ends up no better off than today, or worse, in the very thing they asked for. The centre picture then shows today, the feature as asked and the version you suggest, each as the moment that person meets on the screen and not as a chart of your argument, with the loss drawn where it happens; drawing only your version hides from the user what they asked for. Any other flaw stays a mark on its part, and the picture stays the idea.
- **One or two choices that change its direction**, besides the recommendation: the options, what each leads to, and the one you suggest. Draw each option in the shapes of the centre picture, cropped to the part that differs, so that the difference is the first thing seen: neither a new diagram to learn nor a full copy to compare. A choice that leaves the picture the same is a detail, and so is one the recommendation has already made. When you recommend against building, the first choice is what else would meet the need behind the request.

Make it something to think with, not a poster:

- One centre picture carries the idea. With all other text covered it still tells the story, and after a minute the reader could redraw it from memory.
- Everything else is smaller, with room around it. Cover each element in turn: if the idea survives without it, remove it.
- One or two screens at 2K, at most four on the phone, about 300 words including those inside mock screens. Over that, a detail has got in: move it to the notes.
- Words are labels on the picture, beside what they name. A number appears only when its size is the point, and rounded.
- All of it is visible at rest. A control may only redraw the picture for another choice.
- One quiet line says that this is the big picture, not confirmed yet, with the date. The commit it was read from stays in the notes.

## 3. Build it

Take the look from the feature: the product's palette, type, shapes and objects, read from its own theme files. The layout follows from the centre picture, not from the project's earlier specs. Follow the **frontend-design** skill for the craft and for the generic looks to avoid.

- One `.html` file, or a folder with `index.html` and its assets by relative path. Nothing loads from the internet. The `<title>` names the feature.
- Works at 2560 px wide, where a screen is about 1,300 px high and holds the centre picture, and at 412 px, where the picture is drawn again for the narrow shape instead of shrunk. Text is at least 13 px at 2K and 12 px on the phone after scaling; what carries the idea is much larger.
- Follows the reader's light or dark setting. Controls work by keyboard and touch. Motion only shows a change the reader caused.
- Name people by their role (the shopper, the pilot, the owner), not "I" or "you".

## 4. Look at it

Run the check, with a `--state` for everything a reader can switch to:

```sh
node <skill dir>/scripts/look.mjs <page> --out <folder outside the repo> --state "optionB=document.querySelector('#b').click()"
```

It shoots every screen at 2K and phone width in light and dark, prints words and screens, and lists what is broken. Fix all of it. Then open every picture and fix what the check cannot see, such as a line through a label. Ask of the first screen: can someone think about the feature with this, or is it a dense poster?

Then test the thinking. Give a fresh agent on your strongest model, which has not seen the feature, the 2K pictures and nothing else, and ask, in its own words:

1. What is this, for whom, and why would they want it?
2. How does it work overall? What does that person have at the end that they do not have today?
3. Which choice would you question, and why?
4. What would make this a bad idea?
5. What did you skip or read twice?
6. (once the others are answered) This is what the user asked for, in their words: … Should it be built like that, changed or not at all, and what decides it? How much work is it?

Compare with your five lines. If 1 or 2 is wrong or vague, the picture is at fault: redraw it, don't add a caption. If 4 misses the real weakness in your notes, the page hides it. What it skipped in 5 is redrawn or removed. When 6 differs from your recommendation, or agrees for another reason, go back to step 1: one of the two is wrong. After a change to the centre picture, test again with another fresh agent. Agents put up with clutter that people do not, so good answers do not prove that the page is calm: that is your own look. If you cannot start one, answer the questions yourself from the picture with its text covered.

Check every claim on the page against your facts once more, and against newer evidence in the repo.

## 5. Publish, and ask whether the idea is right

Publish with spec-host, the local page server: its index page, http://127.0.0.1:5195/, shows the exact command under "Add a spec", and the command prints the PC link and the phone link. Open the published address to check it. When spec-host does not answer, give the file path and say so.

The reply is both links, the idea as you understood it in two sentences, your recommendation with what decides it and the work it takes, the choices with your suggestions, and one question: is this the right idea?

Then stop work on the spec: this is the user's product call. In an unattended run, park it there and go on with other work. When the user corrects the idea, redraw the big picture and ask again.

## 6. Add the details

After the yes the big picture stays on top, as easy to take in as before, marked confirmed with the date. Settled choices become part of it, and what the user decided replaces the recommendation. First check again what the details will rest on: a measured figure or a screenshot taken before the code last changed is measured or taken anew, or marked as old.

Then go part by part, the riskiest or the one the user asks about first.

**How a part opens.** From its own place in the picture and from a row of tiles under it that names every part. One part is open at a time, under the tiles, and it carries the part's name. Each has its own address (`#name`), which opens it directly. Back, Escape and a visible link close it and put the reader back where they were. At rest every part is closed.

**What a part holds.** One question leads: the one that could still sink or change this part. It gets the largest visual; a proposed rule or value is tried on recorded data first, and the page says how thin that proof is. Around it, only what changes something for the reader or the builder: what the person sees in every state, what goes wrong and what they see then, limits, who wins when two things happen at once, what must be in place first, which files change. A message drawn on a screen is true in every case that shows it, also when the program cannot know what happened meanwhile. A calculated or guessed figure says so beside it. A part fits one screen at 2K, about 300 words besides quoted texts; the rest goes to the notes with the reason it was dropped.

**What is still open.** A decision sits in its part, with its options, what each leads to and your suggestion. One short list under the parts links to all of them, beside the order of work where it matters.

Run the **architect** skill first when a part changes who owns some data or state, or a protocol between programs.

| the reader has to see | show |
|---|---|
| what a screen does in each case | the same screen in every state, in a row or with a switch |
| what happens in what order, and who does it | lanes over time, stepped through, with what each party holds after each step |
| when something happens, or how long it lasts | a true-to-scale timeline; the cases on the same axis when they differ |
| who may do what, and when | a grid of the rules against the moments, today's rule as the first row |
| which result leads to which decision | a map of the results with the decision in each area, drawn before the trial is run |
| how a text changes | today's words beside the proposed ones, the changes marked |
| how data is shaped and where it lives | one real record at each place it passes, with the changed fields marked |
| which situations lead where | a state map; the **statechart** skill when it must be proven |
| what a value or rule does | a control that recomputes the result with the code's own formula |
| what gets touched | the few files and what changes in each; the **map-repo** skill for a whole repository |
| quantities | a chart, by the **dataviz** skill where the harness has one |

Check with a `--part` for each address. It shoots a part from its top to its end and prints its words and screens; a `--state` shoots one screen only:

```sh
node <skill dir>/scripts/look.mjs <page> --out <folder outside the repo> --part trial --part privacy
```

Open every picture. Then give the 2K pictures to a fresh agent that has not seen the feature, and ask which statements contradict each other or the big picture, what a builder would still have to guess, and what is said more surely than its evidence allows. Publish after each part when the user is following along, otherwise when all of them are checked.

**When a detail touches the confirmed picture:**

- It overturns the idea: stop, redraw the picture and ask again.
- It weakens the idea, such as a cheaper way to most of the gain: put it as a decision in its part and tell the user first, before the rest of the report.
- It corrects a number or a line: correct the picture, log it, and name it in the report with the words before and after.
- It depends on an open decision: the picture stays until the user decides, then changes with it.

The spec is ready to build from when every detail in the notes sits on its part or was dropped for a reason, and no decision is open.

The page is the spec: when a decision falls or the code moves, edit it and publish it under the same name in the same piece of work. It describes the latest state; its history is a change log at the bottom, one dated line per change.

## When two steps do not fit

- **The user asks for details straight away**: draw the big picture first anyway, then open the part they asked about in the same run. Say that the picture is not confirmed.
- **The user has already agreed the idea**, here or in a plan: draw it from their words, mark it confirmed, and go on to the details.
- **A tiny feature**, one part and no choice of direction: one page at once, its few details on the picture. If a sentence does it, no page.
- **Explaining something that exists**: nothing to recommend or confirm. Draw the big picture, then open the parts the reader asks about.
