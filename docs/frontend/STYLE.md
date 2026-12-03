# Writing style: STE-80

These docs follow ASD-STE100 Simplified Technical English about 80% of the way. We use its rules for sentences.
We do not limit words to the STE dictionary: you can use a product or crypto term when GLOSSARY.md lists it.

## Rules
1. Write short sentences. A descriptive sentence has 25 words or fewer. An instruction has 20 words or fewer.
2. Write one instruction in each sentence. Use the imperative: "Select Repay." not "The user should select Repay."
3. Use the active voice. Write "The board shows the health factor." not "The health factor is shown."
4. Use simple tenses: present, simple past, simple future. Do not use "-ing" words as nouns or to start a
   clause ("Selecting Max sets..." is wrong; write "Select Max. The amount changes to...").
   "-ing" is correct only inside a name: "Loading" state, "Pending" status, the "Trading" tab.
5. Use the same term for the same thing every time. Use GLOSSARY.md. Do not use synonyms.
6. Use "must" for a rule. Do not use "should", "may want to", "please", "simply", "just", "easily", "basically".
7. Do not use contractions ("doesn't", "it's"). Do not use "e.g.", "i.e.", "etc.": write "for example" or list
   all items.
8. Do not use em dashes or en dashes as punctuation. Use a full stop, a comma or a colon.
9. Keep articles ("a", "an", "the") in full sentences. Field labels in the template may be noun phrases.
10. Write numbers as digits. Write UI text exactly as the board shows it, in double quotes: "Log in as zee".
11. Put a warning before the step it applies to.
12. One topic in each paragraph. A paragraph has 6 sentences or fewer.

## Words to use for actions
- "Select" for every control (button, tab, chip, row, switch), on desktop and mobile. Not "click", "tap", "press".
- "Type" for text and number fields. "Open" and "Close" for dialogs, sheets, popovers and menus.
- "Show" for what a board puts on the screen. Not "display", "render", "present".

## Check
Run `python3 docs/tools/ste_check.py docs/frontend/<file>.md`. It flags long sentences, passive voice, "-ing" words,
banned words, contractions and dashes. Aim for 90% of sentences with no flag; 80% is the minimum.
