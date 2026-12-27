# Vivodepot — Design

## What Vivodepot stands for

**Your life. Your data. Your decision.**

Vivodepot is a personal depot that brings everything important in a life together in one place – family, finances, home, work,
health – encrypted and kept by people themselves. The documents are stored encrypted with the person themselves, and they decide
what goes where.

What applies:

- The app sends no data from your depot to any server.
- Free · one encrypted file · open core.
- We do not sell data.
- No tracking cookies, no analytics tools and no advertising technologies.
- Vivodepot is a tool. We broker no insurance, no financial products and no advice.

This document describes how Vivodepot looks and why. The values in the header and in the tables are generated from the design
definition (`tools/erscheinung/definition.json`), the type scale (`tools/groessenleiter.json`) and the baked VD-FORMATE block
(`tools/erscheinung/vd-formate.css`). The same values are available in machine-readable form, in the format of the W3C Design Tokens
Community Group, in `docs/design-tokens.tokens.json`. To change a value, change the definition, not this document. A German version
is in `docs/DESIGN_de.md`.

## 1. Overview

Vivodepot is a personal depot for everything important in life, and it should feel like a well-kept folder on a quiet desk: warm
paper, a single accent colour, clear lines, nothing that begs for attention. The decision comes first, the details on request.
Whoever opens the depot sees where they are and what comes next; everything else unfolds when it is needed.

The hallmarks:

- **One accent colour.** Sage, derived from the green in the shield of the logo, means action and place. No second brand colour in the
  interface; the gold stays in the logo.
- **Surface, not line.** Areas are set apart by surfaces in two or three warm tones. Lines are hairlines at edges; cards carry a
  hairline, fields a stronger edge, so you can see where to write.
- **Flat.** Cards have no shadow. Only things that float above the page have one: menu, suggestion list, dialog.
- **Calm type.** Inter in a few steps; the title of a page is the only large line.
- **Light, night and high contrast with the same meaning.** A colour means the same in every mode; only its value changes.
- **The reference is the approved mock-up of 13 November 2026**, desktop and mobile; its deviations were decided on 25 November
  2026. Each value the mock-up uses has one name in the definition (U2-ADR-525).

## 2. Colours

Every colour has exactly one meaning. A colour that means warning appears nowhere else; a colour that means action is never
decoration. That is why the table gives every colour its sentence. Light is the default. Night darkens the surfaces and lightens
the ink; the accent surfaces stay, and the text on them stays light. High contrast sets ink and lines to black, the page to white
and deepens the sage to 7:1 against white.

{{tabelle:farben}}

On top of the colours sit the roles of the second layer. A place in the interface names a role, not a colour; another appearance
changes the colour behind the role, never the role itself.

{{tabelle:bedeutung}}

The person in a sub-depot shows in their own tone, one of eight named tones, but only in the depot switcher, in the 3 px strip at
the top and in the context line. The interface stays sage, so nobody thinks they are in a different application.

## 3. Typography

The typeface is Inter, shipped with the package and never loaded from the network; PDFs carry their own subset of the same face.
Every font size in the application points to a step of the type scale; there are no free sizes. On a phone (up to
{{wert:umbrueche.schmal_bis_px}} px wide) body text, labels and input rise by one step, so they stay readable in the hand and iOS
does not zoom in while typing.

{{tabelle:stufen}}

Weights: regular for text, medium for buttons, semibold for the current place and section titles, 650 for the page title. Line
height is 1.45 for text and 1.25 for titles. Hints, errors and small print are never smaller than 14 px; what is too small to read
does not belong on the screen.

## 4. Layout and grid

Spacing comes from a series of seven steps in increments of 4 and 8 px, with in-between values where the mock-up shows them. They
are set in rem, so the person's font size setting scales the spacing too.

{{tabelle:abstaende}}

On a computer the sidebar is on the left and the content on the right; from {{wert:umbrueche.dreispaltig_ab_px}} px wide a side
panel sits next to it. Fields sit in a grid of {{wert:raster.breit}} columns; each field is half or full width. The wide view applies
from {{wert:umbrueche.breit_ab_px}} px; below that the grid has one column; on a phone-sized screen the sidebar becomes a menu
and a bar with four destinations appears at the bottom. The narrow view is tested at 375 px.

On a phone and with a finger, targets are at least {{wert:treffer.wert}} high and wide; with a mouse a button measures 34 px and a
sidebar row 32 px, as in the mock-up. The font size can be raised in two steps to 112.5 % and 125 %, on top of browser zoom. Because
font sizes and spacing are in rem, the page stays usable up to 200 % zoom: columns reflow, nothing needs sideways scrolling, no text is cut off.

Named layout sizes:

{{tabelle:masse}}

## 5. Depth, shape and radius

Vivodepot is flat. The page, the sidebar and the cards lie on one level and differ by their surface. Depth is shown only by what
lies above the page and goes away again: a menu and a suggestion list with a light shadow, a dialog and the search palette with a
deep shadow and a scrim behind. A band of colour at the top of a surface shows where you are: sage for the active tab, the person's
tone in a sub-depot.

{{tabelle:schatten}}

Corners are soft but not round: 6 px for fields, 7 px for buttons, 8 px for cards and messages, 10 px for menus, 12 px for dialogs.
Only pills (labels, depot choice) and circles (the person's mark) are round. The larger a surface, the larger its radius.

{{tabelle:radien}}

## 6. Building blocks by surface

Every element type has exactly one template, like a paragraph style in a word processor. The templates are the third layer of the
definition; from them the VD-FORMATE block is baked, one rule per type under a `.vd-` class. A place uses its template instead of
carrying values of its own.

{{tabelle:bausteine}}

- **Core (the application).** Sidebar on a neutral surface, white top bar with a hairline, content on paper, fields in the grid. The
  core carries its appearance through the house appearance module.
- **Studio.** The same templates, baked into the studio; a workspace with sidebar, canvas and side panel, three columns from
  {{wert:umbrueche.dreispaltig_ab_px}} px.
- **Reader app.** Uses the VD-FORMATE block and has its own night values. It only shows and never changes, so it has no fields, but
  the same titles, cards, labels and messages.
- **Website.** The website uses the same typeface, the same colours and the same type scale. The website explains; the application
  acts. Where the website differs: consecutive sections alternate between white (--white) and the neutral surface (--flaeche-neutral), without lines or gradients; dark bands stay and the footer stays green. Diagrams and tables may show the areas in their colours (--s-gesundheit to --s-vorsorge), with ink text on them at 4.5:1 or more. From 768 px width larger steps apply: page title 28 px, section 20 px, group 17 px, body text 16 px with line height 1.55, main button 44 px high; drawings keep the application steps. Nothing is centred; from 1280 px the content starts 90 px from the edge, below that 24 px.
- **Output as PDF.** Text in near black, Inter as an embedded font, the wordmark of the brand in force at the top only if it is
  readable on white, otherwise dark. Every output carries the line “Created with Vivodepot”. The emergency card is exactly one card
  in A6, not a sheet.
- **Output as QR.** Black on white with a wide quiet zone, error correction M, as an image with a description for screen readers. If
  the content does not fit in one code, Vivodepot splits it into numbered parts.

## 7. Modes

Vivodepot has three application modes and a view for relatives. Each mode has a colour that only the house sets; no brand may change
it.

- **Anchor (your own depot).** The default. Sage, no marking.
- **Power of attorney (for another person).** Whoever works in another person's depot should see it at all times without the
  interface turning foreign. So the surface stays sage; the person shows in their tone in the strip at the top, in the circle of the
  depot switcher and in the context line below the top bar.
- **Relatives.** The planned view for trusted people: a few sheets with what is needed if the worst happens. Its colour is a muted
  amber.
- **Emergency.** Red and read-only: nothing can be edited, nothing distracts. A red “Emergency” label, a red band on the emergency
  card, notices about new versions disappear. The emergency surface and its text have their own values for light and night.

## 8. Low threshold

Vivodepot should work without expert knowledge and without a manual. The aids for this are not hidden in a menu; they are the first,
always open section of the settings and buttons in the top bar. Both show the same state.

- **Magnifier means larger text.** There is no separate magnifier any more; font size is the only enlargement, in three steps, and
  everything grows with it, including spacing and fields. The magnifier icon in the top bar is search.
- **Contrast.** A switch for high contrast: black ink and lines, white surface, deeper sage, a border on every field.
- **Night.** Dark surfaces, light ink, the same meanings. Without a choice of its own Vivodepot follows the device, for night and for
  contrast; whoever switches keeps their choice for the session.
- **Pauses.** Nobody has to finish anything in one go. Vivodepot saves by itself and says that stopping is fine at any time. Motion
  stays small and short.

## 9. Language in the interface

The interface speaks in an adult, matter-of-fact way. Steps, headings and buttons are named after the thing, not as a question to
the person and not as a let's-do-it sentence: “Will”, not “Do you have a will?”; “Save”, not “Save now!”.

Where a sentence would have to explain, a pattern does it better: an arrow that shows where it goes; a disclosure instead of a
paragraph; a label instead of a notice; a correctly typed word is underlined in sage instead of a sentence confirming it. What is
obvious is not announced: no “Click here”, no “Tap the button to continue”. When a button is named in text, its real label appears
there, from the same source as the button.

What you enter yourself and what is read in are taken equally seriously. What the person enters carries no mark and no addition.
What is read in carries a small mark followed by the institution it comes from; document and date appear on tap.

## 10. Accessibility

The standard is WCAG 2.2 at level AA.

- **Contrast.** In light and high contrast, text at least 4.5:1 on its surface, large text and marks 3:1; the edge of a field 3:1
  against every surface it sits on, also at night.
- **Focus.** Every operable element shows a visible focus in ink, 2 px wide and offset; fields show it as a heavier edge. The first
  tab stop is “Skip to content”.
- **Announcements.** Messages and saving are announced to screen readers without stealing focus.
- **Target size.** At least {{wert:treffer.wert}} on a phone and with a finger; protected elements never below 24 × 24 px.
- **Zoom.** Up to 200 % without loss of content or function; no sideways scrolling at 375 px.
- **Never meaning by colour alone.** Links are underlined, states carry a word, errors appear as a sentence at the field.
- **Motion.** Short transitions ({{wert:uebergaenge.0.wert}} to {{wert:uebergaenge.2.wert}}). Whoever asks the device for less motion
  sees saving, highlighting, waiting and read-aloud without animation.

## 11. Other brands

Vivodepot is infrastructure: an institution can bring its own appearance as a module, without changing the core. An appearance
swaps values, not rules. It may set the colours of the brand (accent, surfaces, lines, ink), but only the hue; Vivodepot controls
the lightness so every brand stays readable. If no version of a brand colour can carry readability, the colour is rejected, not
darkened. An institution may show its logo instead of the Vivodepot logo; the application shows “Powered by Vivodepot”
unless a signed module switches the notice off; everything that leaves the application always says “Created with Vivodepot”.

A brand may not change what carries meaning: warning, error, origin, emergency, the colours of the modes and of the traffic light. A
module that sets any of these names is rejected as a whole: meaning is not branding. The house also keeps the minimum font size, the
“larger text” setting, focus, the backup indicator and everything that shows checks and signatures. These places sit in a
protective style sheet that is applied last. If an appearance pushes a protected element out of sight, it is dropped and the
application shows its basic form. An appearance is applied only before a depot is opened and only from a signed module; a depot
file never recolours the application.

## 12. Do's and don'ts

**Do**

- Name a role or a token of the definition; never write a number or a colour value into a rule.
- Add a new element type as a template to the definition and bake it; then every surface uses it.
- Separate with surfaces, draw lines only at edges, a stronger edge only around fields.
- Name the title after the thing; one page, one title.
- Show the decision first, details on demand.
- Check in light, night and high contrast, on a computer and at 375 px.

**Don't**

- No second accent colour, no gold in the interface, no amber except for warnings.
- No shadow on cards; no borders around sections.
- No text below 14 px, no size outside the scale.
- No explanatory sentences where a pattern will do, and no instructions for obvious buttons.
- No marks or additions on what the person entered themselves.
- No module that touches warning, emergency, origin or mode colours.
- Never write values into this document by hand; it is generated.
