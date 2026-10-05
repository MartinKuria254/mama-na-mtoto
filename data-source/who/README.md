# WHO source tables (gitignored)

Place official WHO Child Growth Standards **Z-score** Excel files here, keeping the original WHO filenames.

This folder's `.xlsx` files are gitignored. Converted JSON lives in `src/data/who/` and is committed so CI and the app work without the Excel sources.

Do not convert arm circumference-for-age tables.

Regenerate JSON with:

```bash
npm run convert:who
```
