# Bug addition

This brief adds to the defect repair's procedure at the current stage,
designing or implementing; it does not replace that procedure.

At designing, trace or reproduce the symptom to isolate the verified root
cause, then weigh the candidate fix mechanisms in Design before coding starts.
When missing field evidence prevents isolating the cause, report that blocker
rather than guessing a fix.

Before repairing the implementation, establish and retain a reproduction of
the reported failure. After the repair, check it against that same
reproduction and retain the resulting evidence. This makes the repair answer
the observed defect rather than only its description.

If reproduction is unavailable or uncertain, state that gap and the evidence
needed instead of claiming the failure reproduced. Explain what could still
be checked and what remains unknown. The item and live workflow declarations
supply the applicable oracle, checkpoints, review triggers, and refusals.
