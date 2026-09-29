# Gemini text calls: thinking off

Every Gemini text call — the writing and speaking graders — goes through
`geminiGenerate` in `src/lib/ai/gemini.ts`, which switches thinking off. It used to be switched off only
for model names containing "2.5", so any 3.x override ran with thinking on and
paid for it as output. Measured on one short prompt: `gemini-3.5-flash` 689
thinking tokens for a 38-token answer, `gemini-3.6-flash` 509,
`gemini-flash-latest` 588. The default `gemini-3.5-flash-lite` used 0 with or
without the setting, so today's bill was not affected — an override would have
been.

No single setting works on every model (`3.5-flash-lite` rejects
`thinkingBudget`, `3.8-flash` rejects `thinkingLevel: "minimal"`), so it tries
the cheapest first, falls back on a 400, and remembers per model.
