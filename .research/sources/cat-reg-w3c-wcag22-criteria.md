---
kind: source
fetched: 2026-12-27T21:19:58Z
published: 2024-12-12
source_url: https://www.w3.org/WAI/WCAG22/wcag.json
status: active
provenance: source-direct
---

# W3C — WCAG 2.2 success criteria (machine-readable `wcag.json`): every Level A and Level AA criterion

Retrieval note: Fetched directly as JSON from w3.org on 2026-12-27 UTC (HTTP 200). The JSON is the WAI's structured export of the WCAG 2.2 Recommendation (W3C Recommendation dated 12 December 2024; first published 5 October 2023); each criterion's `content` field is the normative text. Quoted verbatim with HTML markup removed and whitespace normalised; informative `Note` blocks embedded in the JSON are omitted from the quotations (they are non-normative under 5.1) and the `versions` field is reported in each heading. The JSON lists 87 entries: 86 live criteria (31 Level A, 24 Level AA, 31 Level AAA) plus the obsolete 4.1.1 entry, which carries no level and `versions` of 2.0 and 2.1 only. All 55 Level A and AA criteria are quoted below in numeric order, grouped by Principle.

Counts verified from the JSON on 2026-12-27: Level A = 31, Level AA = 24, A+AA = 55;
of these, 6 are new in 2.2 (2.4.11, 2.5.7, 2.5.8, 3.2.6, 3.3.7, 3.3.8) and 4.1.1 Parsing is absent.

<span id="s1"></span>
> This criterion was originally adopted to address problems that assistive technology had directly parsing HTML. Assistive technology no longer has any need to directly parse HTML. Consequently, these problems either no longer exist or are addressed by other criteria. This criterion no longer has utility and is removed.

Scope: The JSON's own statement on 4.1.1 Parsing, which it lists with no level and `versions` ['2.0', '2.1'] only — i.e. it is not a WCAG 2.2 criterion. A page conforming to WCAG 2.1 AA still had to meet 4.1.1; a page conforming to 2.2 AA does not.

## Principle 1: Perceivable

**Principle text (verbatim from JSON `content`):** Information and user interface components must be presentable to users in ways they can perceive.

### Guideline 1.1: Text Alternatives

#### Success Criterion 1.1.1 Non-text Content (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s2"></span>
> All non-text content that is presented to the user has a text alternative that serves the equivalent purpose, except for the situations listed below.
> **Controls, Input**
> - If non-text content is a control or accepts user input, then it has a name that describes its purpose. (Refer to Success Criterion 4.1.2 for additional requirements for controls and content that accepts user input.)
> **Time-Based Media**
> - If non-text content is time-based media, then text alternatives at least provide descriptive identification of the non-text content. (Refer to Guideline 1.2 for additional requirements for media.)
> **Test**
> - If non-text content is a test or exercise that would be invalid if presented in text, then text alternatives at least provide descriptive identification of the non-text content.
> **Sensory**
> - If non-text content is primarily intended to create a specific sensory experience, then text alternatives at least provide descriptive identification of the non-text content.
> **CAPTCHA**
> - If the purpose of non-text content is to confirm that content is being accessed by a person rather than a computer, then text alternatives that identify and describe the purpose of the non-text content are provided, and alternative forms of CAPTCHA using output modes for different types of sensory perception are provided to accommodate different disabilities.
> **Decoration, Formatting, Invisible**
> - If non-text content is pure decoration, is used only for visual formatting, or is not presented to users, then it is implemented in a way that it can be ignored by assistive technology.

Scope: Establishes the text-alternative floor for every non-text element, with named exceptions for controls (which fall to 4.1.2), time-based media (which fall to 1.2), tests, sensory content, CAPTCHA and decoration. It does not prescribe alt-text length or authoring tooling.

### Guideline 1.2: Time-based Media

#### Success Criterion 1.2.1 Audio-only and Video-only (Prerecorded) (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s3"></span>
> For prerecorded audio-only and prerecorded video-only media, the following are true, except when the audio or video is a media alternative for text and is clearly labeled as such:
> **Prerecorded Audio-only**
> - An alternative for time-based media is provided that presents equivalent information for prerecorded audio-only content.
> **Prerecorded Video-only**
> - Either an alternative for time-based media or an audio track is provided that presents equivalent information for prerecorded video-only content.

Scope: Requires an alternative (a transcript or audio description track, per the Understanding doc) for prerecorded audio-only content such as a podcast or music upload. It does not require captions for audio-only content; 1.2.2 covers video.

#### Success Criterion 1.2.2 Captions (Prerecorded) (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s4"></span>
> Captions are provided for all prerecorded audio content in synchronized media, except when the media is a media alternative for text and is clearly labeled as such.

Scope: Requires synchronised captions for all prerecorded video with audio. It does not define caption accuracy, timing tolerances or speaker identification (DOJ guidance names those).

#### Success Criterion 1.2.3 Audio Description or Media Alternative (Prerecorded) (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s5"></span>
> An alternative for time-based media or audio description of the prerecorded video content is provided for synchronized media, except when the media is a media alternative for text and is clearly labeled as such.

Scope: Requires an audio track describing the visual action OR a full text alternative for prerecorded video. It does not require both; 1.2.5 (AA) requires the audio description specifically.

#### Success Criterion 1.2.4 Captions (Live) (Level AA)

`versions`: 2.0, 2.1, 2.2

<span id="s6"></span>
> Captions are provided for all live audio content in synchronized media.

Scope: Requires live captions for live audio content in synchronised media — the criterion that reaches a live stream with speech. It does not say how captions are produced (CART, automatic, etc.).

#### Success Criterion 1.2.5 Audio Description (Prerecorded) (Level AA)

`versions`: 2.0, 2.1, 2.2

<span id="s7"></span>
> Audio description is provided for all prerecorded video content in synchronized media.

Scope: Requires audio description for all prerecorded video, removing the text-alternative option 1.2.3 allowed. It does not extend to live video.

### Guideline 1.3: Adaptable

#### Success Criterion 1.3.1 Info and Relationships (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s8"></span>
> Information, structure, and relationships conveyed through presentation can be programmatically determined or are available in text.

Scope: Requires that structure (headings, lists, tables, form labels, landmarks) be programmatically determinable, not merely visual. It does not enumerate which ARIA roles to use.

#### Success Criterion 1.3.2 Meaningful Sequence (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s9"></span>
> When the sequence in which content is presented affects its meaning, a correct reading sequence can be programmatically determined.

Scope: Requires the DOM/reading order to preserve meaning when presented sequentially (as a screen reader does). It does not fix any particular visual layout.

#### Success Criterion 1.3.3 Sensory Characteristics (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s10"></span>
> Instructions provided for understanding and operating content do not rely solely on sensory characteristics of components such as shape, color, size, visual location, orientation, or sound.

Scope: Forbids relying on shape, colour, size, position or sound alone to convey instructions. It does not forbid using such cues alongside a text label.

#### Success Criterion 1.3.4 Orientation (Level AA)

`versions`: 2.1, 2.2

<span id="s11"></span>
> Content does not restrict its view and operation to a single display orientation, such as portrait or landscape, unless a specific display orientation is essential.

Scope: Forbids locking content to a single orientation (portrait/landscape) unless that orientation is essential. Relevant to mobile players and upload flows.

#### Success Criterion 1.3.5 Identify Input Purpose (Level AA)

`versions`: 2.1, 2.2

<span id="s12"></span>
> The purpose of each input field collecting information about the user can be programmatically determined when:
> - The input field serves a purpose identified in the Input Purposes for user interface components section; and
> - The content is implemented using technologies with support for identifying the expected meaning for form input data.

Scope: Requires form fields that collect specific personal data (name, email, address, phone, etc.) to identify their purpose programmatically (e.g. `autocomplete` attributes) so browsers and assistive tech can autofill. It lists the purposes in the Understanding doc, not in the criterion.

### Guideline 1.4: Distinguishable

#### Success Criterion 1.4.1 Use of Color (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s13"></span>
> Color is not used as the only visual means of conveying information, indicating an action, prompting a response, or distinguishing a visual element.

Scope: Forbids colour as the only visual means of conveying information, indicating an action, prompting a response or distinguishing a element. Does not forbid colour use generally.

#### Success Criterion 1.4.2 Audio Control (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s14"></span>
> If any audio on a web page plays automatically for more than 3 seconds, either a mechanism is available to pause or stop the audio, or a mechanism is available to control audio volume independently from the overall system volume level.

Scope: If any audio plays automatically for more than three seconds, a mechanism must pause/stop it or control its volume independent of system volume. This criterion is also applied to ALL content under 5.2.5 Non-Interference.

#### Success Criterion 1.4.3 Contrast (Minimum) (Level AA)

`versions`: 2.0, 2.1, 2.2

<span id="s15"></span>
> The visual presentation of text and images of text has a contrast ratio of at least 4.5:1, except for the following:
> **Large Text**
> - Large-scale text and images of large-scale text have a contrast ratio of at least 3:1;
> **Incidental**
> - Text or images of text that are part of an inactive user interface component, that are pure decoration, that are not visible to anyone, or that are part of a picture that contains significant other visual content, have no contrast requirement.
> **Logotypes**
> - Text that is part of a logo or brand name has no contrast requirement.

Scope: Sets the 4.5:1 contrast floor for normal text and 3:1 for large-scale text and images of large-scale text, with exceptions for inactive components, decoration, invisible text, text within pictures and logotypes. It does not set a non-text contrast floor (1.4.11 does).

#### Success Criterion 1.4.4 Resize Text (Level AA)

`versions`: 2.0, 2.1, 2.2

<span id="s16"></span>
> Except for captions and images of text, text can be resized without assistive technology up to 200 percent without loss of content or functionality.

Scope: Requires that text can be resized to 200% without assistive technology and without loss of content or function. Does not require the author to supply the zoom control.

#### Success Criterion 1.4.5 Images of Text (Level AA)

`versions`: 2.0, 2.1, 2.2

<span id="s17"></span>
> If the technologies being used can achieve the visual presentation, text is used to convey information rather than images of text except for the following:
> **Customizable**
> - The image of text can be visually customized to the user's requirements;
> **Essential**
> - A particular presentation of text is essential to the information being conveyed.

Scope: Forbids images of text for static text unless customised or essential (e.g. a logo). Does not forbid text inside images that is decorative or part of a picture.

#### Success Criterion 1.4.10 Reflow (Level AA)

`versions`: 2.1, 2.2

<span id="s18"></span>
> Content can be presented without loss of information or functionality, and without requiring scrolling in two dimensions for:
> - Vertical scrolling content at a width equivalent to 320 CSS pixels;
> - Horizontal scrolling content at a height equivalent to 256 CSS pixels.
> Except for parts of the content which require two-dimensional layout for usage or meaning.

Scope: Requires content to reflow at 320 CSS px width (1280 px at 400% zoom) without two-dimensional scrolling, except for content requiring two dimensions (maps, spreadsheets, toolbars, games). This is the criterion a fixed-width player or chat panel most often fails.

#### Success Criterion 1.4.11 Non-text Contrast (Level AA)

`versions`: 2.1, 2.2

<span id="s19"></span>
> The visual presentation of the following have a contrast ratio of at least 3:1 against adjacent color(s):
> **User Interface Components**
> - Visual information required to identify user interface components and states, except for inactive components or where the appearance of the component is determined by the user agent and not modified by the author;
> **Graphical Objects**
> - Parts of graphics required to understand the content, except when a particular presentation of graphics is essential to the information being conveyed.

Scope: Sets a 3:1 contrast floor for UI components' visual boundaries and states, and for graphical objects needed to understand content, with exceptions for inactive components, pure decoration, colour-dependent identification and user-agent defaults. It does not set a text floor (1.4.3 does).

#### Success Criterion 1.4.12 Text Spacing (Level AA)

`versions`: 2.1, 2.2

<span id="s20"></span>
> In content implemented using markup languages that support the following text style properties, no loss of content or functionality occurs by setting all of the following and by changing no other style property:
> - Line height (line spacing) to at least 1.5 times the font size;
> - Spacing following paragraphs to at least 2 times the font size;
> - Letter spacing (tracking) to at least 0.12 times the font size;
> - Word spacing to at least 0.16 times the font size.
> Exception: Human languages and scripts that do not make use of one or more of these text style properties in written text can conform using only the properties that exist for that combination of language and script.

Scope: Requires that content not lose text or functionality when a user applies the listed spacing overrides (line height 1.5×, paragraph 2×, letter spacing 0.12×, word spacing 0.16×). It does not require the author to apply those spacings.

#### Success Criterion 1.4.13 Content on Hover or Focus (Level AA)

`versions`: 2.1, 2.2

<span id="s21"></span>
> Where receiving and then removing pointer hover or keyboard focus triggers additional content to become visible and then hidden, the following are true:
> **Dismissible**
> - A mechanism is available to dismiss the additional content without moving pointer hover or keyboard focus, unless the additional content communicates an input error or does not obscure or replace other content;
> **Hoverable**
> - If pointer hover can trigger the additional content, then the pointer can be moved over the additional content without the additional content disappearing;
> **Persistent**
> - The additional content remains visible until the hover or focus trigger is removed, the user dismisses it, or its information is no longer valid.
> Exception: The visual presentation of the additional content is controlled by the user agent and is not modified by the author.

Scope: Governs hover/focus tooltips and popovers: they must be dismissible (Esc), hoverable and persistent. Does not require that such content exist.

## Principle 2: Operable

**Principle text (verbatim from JSON `content`):** User interface components and navigation must be operable.

### Guideline 2.1: Keyboard Accessible

#### Success Criterion 2.1.1 Keyboard (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s22"></span>
> All functionality of the content is operable through a keyboard interface without requiring specific timings for individual keystrokes, except where the underlying function requires input that depends on the path of the user's movement and not just the endpoints.

Scope: Requires all functionality to be operable via a keyboard interface without requiring specific keystroke timing. It does not require that a keyboard be the only input.

#### Success Criterion 2.1.2 No Keyboard Trap (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s23"></span>
> If keyboard focus can be moved to a component of the page using a keyboard interface, then focus can be moved away from that component using only a keyboard interface, and, if it requires more than unmodified arrow or tab keys or other standard exit methods, the user is advised of the method for moving focus away.

Scope: Forbids keyboard traps: if focus can enter a component with the keyboard, it must be able to leave it using the keyboard alone. Also applied to ALL content under 5.2.5.

#### Success Criterion 2.1.4 Character Key Shortcuts (Level A)

`versions`: 2.1, 2.2

<span id="s24"></span>
> If a keyboard shortcut is implemented in content using only letter (including upper- and lower-case letters), punctuation, number, or symbol characters, then at least one of the following is true:
> **Turn off**
> - A mechanism is available to turn the shortcut off;
> **Remap**
> - A mechanism is available to remap the shortcut to include one or more non-printable keyboard keys (e.g., Ctrl, Alt);
> **Active only on focus**
> - The keyboard shortcut for a user interface component is only active when that component has focus.

Scope: If single-character shortcut keys are provided, they must be turn-off-able, remappable, or active only on focus. Relevant to player hotkeys (space, m, f, arrows).

### Guideline 2.2: Enough Time

#### Success Criterion 2.2.1 Timing Adjustable (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s25"></span>
> For each time limit that is set by the content, at least one of the following is true:
> **Turn off**
> - The user is allowed to turn off the time limit before encountering it; or
> **Adjust**
> - The user is allowed to adjust the time limit before encountering it over a wide range that is at least ten times the length of the default setting; or
> **Extend**
> - The user is warned before time expires and given at least 20 seconds to extend the time limit with a simple action (for example, "press the space bar"), and the user is allowed to extend the time limit at least ten times; or
> **Real-time Exception**
> - The time limit is a required part of a real-time event (for example, an auction), and no alternative to the time limit is possible; or
> **Essential Exception**
> - The time limit is essential and extending it would invalidate the activity; or
> **20 Hour Exception**
> - The time limit is longer than 20 hours.

Scope: Forbids time limits unless they can be extended (turn off, adjust, or extend to at least 10× the default) with exceptions for real-time events, essential limits and 20-hour-plus limits. Session timeouts in an app are in scope.

#### Success Criterion 2.2.2 Pause, Stop, Hide (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s26"></span>
> For moving, blinking, scrolling, or auto-updating information, all of the following are true:
> **Moving, blinking, scrolling**
> - For any moving, blinking or scrolling information that (1) starts automatically, (2) lasts more than five seconds, and (3) is presented in parallel with other content, there is a mechanism for the user to pause, stop, or hide it unless the movement, blinking, or scrolling is part of an activity where it is essential; and
> **Auto-updating**
> - For any auto-updating information that (1) starts automatically and (2) is presented in parallel with other content, there is a mechanism for the user to pause, stop, or hide it or to control the frequency of the update unless the auto-updating is part of an activity where it is essential.

Scope: Requires a mechanism to pause, stop or hide any moving, blinking, scrolling or auto-updating content that starts automatically, lasts more than five seconds and is presented in parallel with other content. Also applied to ALL content under 5.2.5. Does not require a pause for a video the user started.

### Guideline 2.3: Seizures and Physical Reactions

#### Success Criterion 2.3.1 Three Flashes or Below Threshold (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s27"></span>
> Web pages do not contain anything that flashes more than three times in any one second period, or the flash is below the general flash and red flash thresholds.

Scope: The normative alternatives are that nothing flashes more than three times in any one-second period, or the flash remains below both the general-flash and red-flash thresholds. Also applied to ALL content under 5.2.5.

### Guideline 2.4: Navigable

#### Success Criterion 2.4.1 Bypass Blocks (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s28"></span>
> A mechanism is available to bypass blocks of content that are repeated on multiple web pages.

Scope: Requires a mechanism (skip link, landmarks, headings) to bypass repeated blocks of content on every page. It does not prescribe which mechanism.

#### Success Criterion 2.4.2 Page Titled (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s29"></span>
> Web pages have titles that describe topic or purpose.

Scope: Requires every page to have a title that describes its topic or purpose. A player route that changes content must update the title.

#### Success Criterion 2.4.3 Focus Order (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s30"></span>
> If a web page can be navigated sequentially and the navigation sequences affect meaning or operation, focusable components receive focus in an order that preserves meaning and operability.

Scope: Requires focus order to preserve meaning and operability. Does not require that focus order match visual order in every layout.

#### Success Criterion 2.4.4 Link Purpose (In Context) (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s31"></span>
> The purpose of each link can be determined from the link text alone or from the link text together with its programmatically determined link context, except where the purpose of the link would be ambiguous to users in general.

Scope: Requires each link's purpose to be determinable from its link text alone or from its link text plus its programmatically-determinable context. Generic "click here" links without context fail.

#### Success Criterion 2.4.5 Multiple Ways (Level AA)

`versions`: 2.0, 2.1, 2.2

<span id="s32"></span>
> More than one way is available to locate a web page within a set of web pages except where the web page is the result of, or a step in, a process.

Scope: Requires more than one way (e.g. search, index, sitemap, nav menu) to locate pages within a set of pages, except when the page is the result of a process. It does not mandate which mechanisms.

#### Success Criterion 2.4.6 Headings and Labels (Level AA)

`versions`: 2.0, 2.1, 2.2

<span id="s33"></span>
> Headings and labels describe topic or purpose.

Scope: Requires headings and labels to describe their topic or purpose. It does not require them to be programmatically associated (that is 1.3.1 / 3.3.2 / 4.1.2).

#### Success Criterion 2.4.7 Focus Visible (Level AA)

`versions`: 2.0, 2.1, 2.2

<span id="s34"></span>
> Any keyboard operable user interface has a mode of operation where the keyboard focus indicator is visible.

Scope: Requires a visible keyboard focus indicator on any operable UI component. It does not specify the indicator's colour or size (2.4.13 AAA does).

#### Success Criterion 2.4.11 Focus Not Obscured (Minimum) (Level AA) — **NEW in WCAG 2.2**

`versions`: 2.2

<span id="s35"></span>
> When a user interface component receives keyboard focus, the component is not entirely hidden due to author-created content.

Scope: NEW in 2.2. Forbids a focused component being *entirely* hidden by author-created content (sticky headers, cookie banners, chat docks). Partial obscuring passes AA; full obscuring fails unless the user opened the obscuring content and can reveal focus without advancing focus.

### Guideline 2.5: Input Modalities

#### Success Criterion 2.5.1 Pointer Gestures (Level A)

`versions`: 2.1, 2.2

<span id="s36"></span>
> All functionality that uses multipoint or path-based gestures for operation can be operated with a single pointer without a path-based gesture, unless a multipoint or path-based gesture is essential.

Scope: Forbids multipoint or path-based gestures (pinch zoom, swipe) as the only way to perform an action unless essential or user-agent-provided. Requires a single-tap alternative.

#### Success Criterion 2.5.2 Pointer Cancellation (Level A)

`versions`: 2.1, 2.2

<span id="s37"></span>
> For functionality that can be operated using a single pointer, at least one of the following is true:
> **No Down-Event**
> - The down-event of the pointer is not used to execute any part of the function;
> **Abort or Undo**
> - Completion of the function is on the up-event, and a mechanism is available to abort the function before completion or to undo the function after completion;
> **Up Reversal**
> - The up-event reverses any outcome of the preceding down-event;
> **Essential**
> - Completing the function on the down-event is essential.

Scope: Forbids an action firing on pointer *down* rather than *up* unless the down event is essential, or aborting the up event is possible, or the down event completes a component. Protects against accidental taps.

#### Success Criterion 2.5.3 Label in Name (Level A)

`versions`: 2.1, 2.2

<span id="s38"></span>
> For user interface components with labels that include text or images of text, the name contains the text that is presented visually.

Scope: Forbids an accessible name that does not contain the visible label text, so that a sighted user who speaks the label (voice control) or a screen-reader user who hears the name can match them. Relevant to icon buttons with visible tooltip text.

#### Success Criterion 2.5.4 Motion Actuation (Level A)

`versions`: 2.1, 2.2

<span id="s39"></span>
> Functionality that can be operated by device motion or user motion can also be operated by user interface components and responding to the motion can be disabled to prevent accidental actuation, except when:
> **Supported Interface**
> - The motion is used to operate functionality through an accessibility supported interface;
> **Essential**
> - The motion is essential for the function and doing so would invalidate the activity.

Scope: Forbids motion-based input (shake, tilt) as the only mechanism unless essential or user-agent-provided; a UI toggle must exist. Relevant to device-orientation features.

#### Success Criterion 2.5.7 Dragging Movements (Level AA) — **NEW in WCAG 2.2**

`versions`: 2.2

<span id="s40"></span>
> All functionality that uses a dragging movement for operation can be achieved by a single pointer without dragging, unless dragging is essential or the functionality is determined by the user agent and not modified by the author.

Scope: NEW in 2.2. Forbids dragging as the only way to perform an action (sliders, sortable lists, scrubbers): a single-pointer, non-drag alternative (tap arrows, buttons) must exist unless dragging is essential.

#### Success Criterion 2.5.8 Target Size (Minimum) (Level AA) — **NEW in WCAG 2.2**

`versions`: 2.2

<span id="s41"></span>
> The size of the target for pointer inputs is at least 24 by 24 CSS pixels, except when:
> **Spacing**
> - Undersized targets (those less than 24 by 24 CSS pixels) are positioned so that if a 24 CSS pixel diameter circle is centered on the bounding box of each, the circles do not intersect another target or the circle for another undersized target;
> **Equivalent**
> - The function can be achieved through a different control on the same page that meets this criterion;
> **Inline**
> - The target is in a sentence or its size is otherwise constrained by the line-height of non-target text;
> **User Agent Control**
> - The size of the target is determined by the user agent and is not modified by the author;
> **Essential**
> - A particular presentation of the target is essential or is legally required for the information being conveyed.

Scope: NEW in 2.2. Sets a 24×24 CSS-pixel minimum target size for pointer inputs, with exceptions for spacing (non-overlapping 24-px circles), equivalent controls, inline text targets, user-agent sizing and essential presentation. The 44×44 figure often cited is from platform guidelines, not WCAG.

## Principle 3: Understandable

**Principle text (verbatim from JSON `content`):** Information and the operation of the user interface must be understandable.

### Guideline 3.1: Readable

#### Success Criterion 3.1.1 Language of Page (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s42"></span>
> The default human language of each web page can be programmatically determined.

Scope: Requires the default human language of each page to be programmatically determined (the `lang` attribute). It does not require language of parts (3.1.2).

#### Success Criterion 3.1.2 Language of Parts (Level AA)

`versions`: 2.0, 2.1, 2.2

<span id="s43"></span>
> The human language of each passage or phrase in the content can be programmatically determined except for proper names, technical terms, words of indeterminate language, and words or phrases that have become part of the vernacular of the immediately surrounding text.

Scope: Requires the language of passages or phrases in a different language from the page to be programmatically determined, except for proper names, technical terms, indeterminate text and terms that have become naturalised.

### Guideline 3.2: Predictable

#### Success Criterion 3.2.1 On Focus (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s44"></span>
> When any user interface component receives focus, it does not initiate a change of context.

Scope: Forbids a change of context (focus move, new window, submit) occurring *solely* when a component receives focus. It does not forbid changes on activation.

#### Success Criterion 3.2.2 On Input (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s45"></span>
> Changing the setting of any user interface component does not automatically cause a change of context unless the user has been advised of the behavior before using the component.

Scope: Forbids a change of context occurring on user input (selecting a radio, checking a box, entering text) without advising the user beforehand. Auto-submit-on-change fails without notice.

#### Success Criterion 3.2.3 Consistent Navigation (Level AA)

`versions`: 2.0, 2.1, 2.2

<span id="s46"></span>
> Navigational mechanisms that are repeated on multiple web pages within a set of web pages occur in the same relative order each time they are repeated, unless a change is initiated by the user.

Scope: Requires navigational mechanisms repeated across pages to occur in the same relative order each time. It does not forbid a mechanism being omitted on some pages.

#### Success Criterion 3.2.4 Consistent Identification (Level AA)

`versions`: 2.0, 2.1, 2.2

<span id="s47"></span>
> Components that have the same functionality within a set of web pages are identified consistently.

Scope: Requires components with the same functionality across pages to be identified (named) consistently. A "Search" icon on one page and "Find" on another fails.

#### Success Criterion 3.2.6 Consistent Help (Level A) — **NEW in WCAG 2.2**

`versions`: 2.2

<span id="s48"></span>
> If a web page contains any of the following help mechanisms, and those mechanisms are repeated on multiple web pages within a set of web pages, they occur in the same order relative to other page content, unless a change is initiated by the user:
> - Human contact details;
> - Human contact mechanism;
> - Self-help option;
> - A fully automated contact mechanism.

Scope: NEW in 2.2. If help mechanisms (contact, chat, FAQ) appear on multiple pages, they must be in the same relative location. It does not require that any help mechanism exist.

### Guideline 3.3: Input Assistance

#### Success Criterion 3.3.1 Error Identification (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s49"></span>
> If an input error is automatically detected, the item that is in error is identified and the error is described to the user in text.

Scope: Requires an automatically-detected input error to be identified in text and the item in error to be identified. Does not require a suggestion (3.3.3 does).

#### Success Criterion 3.3.2 Labels or Instructions (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s50"></span>
> Labels or instructions are provided when content requires user input.

Scope: Requires labels or instructions when content requires user input. It does not require the label to be programmatically associated (that is 1.3.1 / 4.1.2).

#### Success Criterion 3.3.3 Error Suggestion (Level AA)

`versions`: 2.0, 2.1, 2.2

<span id="s51"></span>
> If an input error is automatically detected and suggestions for correction are known, then the suggestions are provided to the user, unless it would jeopardize the security or purpose of the content.

Scope: Requires an error suggestion (a known correction) to be given when one is known and the input is identified as erroneous, unless it would jeopardise security or purpose. It does not require suggestions for free-text fields where no suggestion is known.

#### Success Criterion 3.3.4 Error Prevention (Legal, Financial, Data) (Level AA)

`versions`: 2.0, 2.1, 2.2

<span id="s52"></span>
> For web pages that cause legal commitments or financial transactions for the user to occur, that modify or delete user-controllable data in data storage systems, or that submit user test responses, at least one of the following is true:
> **Reversible**
> - Submissions are reversible.
> **Checked**
> - Data entered by the user is checked for input errors and the user is provided an opportunity to correct them.
> **Confirmed**
> - A mechanism is available for reviewing, confirming, and correcting information before finalizing the submission.

Scope: For submissions that cause legal commitments or financial transactions, or that modify/delete user-controllable data in a data storage system, or that submit test responses: at least one of reversal, review-and-correction, or confirmation must be present. Checkout and subscription changes are squarely in scope.

#### Success Criterion 3.3.7 Redundant Entry (Level A) — **NEW in WCAG 2.2**

`versions`: 2.2

<span id="s53"></span>
> Information previously entered by or provided to the user that is required to be entered again in the same process is either:
> - auto-populated, or
> - available for the user to select.
> Except when:
> - re-entering the information is essential,
> - the information is required to ensure the security of the content, or
> - previously entered information is no longer valid.

Scope: NEW in 2.2. Forbids requiring re-entry of information the user has already provided within the same process, unless auto-populated or selectable, with exceptions for essential re-entry, security and expired data.

#### Success Criterion 3.3.8 Accessible Authentication (Minimum) (Level AA) — **NEW in WCAG 2.2**

`versions`: 2.2

<span id="s54"></span>
> A cognitive function test (such as remembering a password or solving a puzzle) is not required for any step in an authentication process unless that step provides at least one of the following:
> **Alternative**
> - Another authentication method that does not rely on a cognitive function test.
> **Mechanism**
> - A mechanism is available to assist the user in completing the cognitive function test.
> **Object Recognition**
> - The cognitive function test is to recognize objects.
> **Personal Content**
> - The cognitive function test is to identify non-text content the user provided to the website.

Scope: NEW in 2.2. Forbids a cognitive-function test (remembering, transcribing, puzzle-solving) in any authentication step unless an alternative method, an assistive mechanism, object recognition or personal content is provided. The JSON's informative Note 2 for this criterion (quoted as the final span below) names password-manager support and copy/paste as satisfying mechanisms — directly relevant to an emailed one-time code.

<span id="s55"></span>
> Note 2
> Examples of mechanisms that satisfy this criterion include: support for password entry by password managers to reduce memory need, and copy and paste to reduce the cognitive burden of re-typing.

Scope: The JSON's informative (non-normative) Note 2 on 3.3.8. It gives examples of what counts as a 'mechanism' — password-manager entry and copy/paste — which is the textual basis for treating an autofillable or pasteable one-time code as satisfying the criterion. It does not mention one-time codes, email, or SMS specifically; applying it to an OTP flow is the synthesis's reading.

## Principle 4: Robust

**Principle text (verbatim from JSON `content`):** Content must be robust enough that it can be interpreted by a wide variety of user agents, including assistive technologies.

### Guideline 4.1: Compatible

#### Success Criterion 4.1.2 Name, Role, Value (Level A)

`versions`: 2.0, 2.1, 2.2

<span id="s56"></span>
> For all user interface components (including but not limited to: form elements, links and components generated by scripts), the name and role can be programmatically determined; states, properties, and values that can be set by the user can be programmatically set; and notification of changes to these items is available to user agents, including assistive technologies.

Scope: Requires every custom UI component to expose its name, role, states and values programmatically, and to keep states (expanded, selected, pressed) updated. It is the foundation for 1.1.1's control rule.

#### Success Criterion 4.1.3 Status Messages (Level AA)

`versions`: 2.1, 2.2

<span id="s57"></span>
> In content implemented using markup languages, status messages can be programmatically determined through role or properties such that they can be presented to the user by assistive technologies without receiving focus.

Scope: Requires status messages (success, error, progress, search-results counts) to be programmatically determinable through role or properties *without* receiving focus, so screen readers announce them. Toasts and live-upload progress are in scope.
