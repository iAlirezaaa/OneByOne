# Workbook verification

Built with @oai/artifact-tool. Persian worksheets: روز، هفته، راهنما. All task inputs ship empty.

## Recalculation checks

- Two dated tasks: planned 75, completed 50%, variance +5, weekly completed 1.
- Cancelled task excluded from planned load and completion denominator.
- Actual zero stays distinct from missing actual time.
- Missing actual leaves row variance blank.
- Saturday included; next Saturday excluded from selected week.
- Final reserved task row contributes to date and week totals.
- Missing estimate and missing date remain visible in summary prompts.

No unexpected formula error was reported by the final scan. Date and time values are numeric. Saturday-first weekly totals use an exclusive next-Saturday boundary. Worksheet formatting and native dropdown validation are included.

## Rendering and exported features

All three sheets were rendered with Artifact Tool. Native LibreOffice PDF conversion was also reviewed to verify Persian word order; native output preserves the intended RTL text, while Artifact Tool preview has a bidirectional text rendering limitation. Exported OOXML was checked for formula caches, error values, and four validation ranges (status, importance, task duration, weekly capacity). No cached cell error was present.

## Limits

Live input-change checks used Artifact Tool; no Microsoft Excel session was available. Native sheet-view right-to-left is not exposed in the documented authoring API; the columns are arranged and text aligned for right-to-left reading. The row limit is 200 tasks and is explained in the workbook. Save a separate file each week to preserve weekly capacity and review fields. Use the separate printable PDF pack for printing.
