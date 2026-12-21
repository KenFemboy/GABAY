# Filipino review

GABAY's Filipino text (`Frontend/src/shared/i18n/fil.js`) is still a copy of the English, line by line, marked `// TODO review` or `// TODO translate`. Nobody machine-translates it (Stage 17 decision, 2026-12-01). A Filipino speaker translates it in a spreadsheet, and a script copies the result back.

## For the translator

1. Open `fil-review.csv` in Excel, Google Sheets or LibreOffice. Each row is one piece of text on screen:
   - **key**: the text's name in GABAY. Don't change it.
   - **English**: what GABAY says now.
   - **Filipino now**: what Filipino users see now. For most rows it is still the English copy.
   - **Screen**: where the text shows, so you can look at it in GABAY.
   - **New Filipino**: write your translation here.
2. Keep words in braces exactly as they are, for example `{count}`, `{name}` or `{year}`. GABAY puts a number or a name there. You can move them within the sentence.
3. Text whose key ends in `.one` is used for exactly 1 (for example "1 goal"). Text ending in `.other` is used for every other number. Translate both, even if they are the same in Filipino.
4. Leave **New Filipino** empty for anything you haven't done yet. You can send the file back in parts.
5. If the English is already right in Filipino (for example "IEP" or "Email"), copy it into **New Filipino**, so the script knows you checked it.
6. Save as **CSV UTF-8** (in Excel: File > Save As > "CSV UTF-8 (Comma delimited)"). Plain "CSV" loses letters like ñ, and the script refuses such a file.

## For the developer

From the repository folder:

```
node docs/i18n/merge-fil-review.mjs path/to/filled.csv --dry-run
node docs/i18n/merge-fil-review.mjs path/to/filled.csv
node docs/i18n/export-fil-review.mjs
```

1. **--dry-run** lists what would happen and changes nothing.
2. The second command writes each filled row into `fil.js` and removes its TODO mark. It leaves out, and lists, any row whose key GABAY doesn't have or whose words in braces differ from the English. It also lists rows whose English text changed after the export, so you can check them; those rows are still merged. If the new `fil.js` would not load, the merge is undone.
3. Run the frontend tests and lint, look at a few screens in Filipino, and commit.
4. Then run the export again. `fil-review.csv` then lists only what is still marked TODO, including strings added since the last round.

The scripts need Node only, with no packages. `Frontend/src/shared/i18n/filReview.test.js` tests them.
