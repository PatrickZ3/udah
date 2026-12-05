# docs/design

This folder is the design source of truth for Udah?.

- `tokens.md`: colours, type, spacing, shapes and components. Put these into Tailwind's theme in `app/globals.css`.
- `screens/`: a PNG of each mockup screen. Shows how each screen should look.
- `source/`: the original mockup HTML, with the exact CSS values. Read it, don't run it: the `{{...}}` placeholders and `<sc-for>` tags come from the mockup tool and won't render in a browser.

| Screen | File |
|---|---|
| Today (phone) | Main |
| Today (desktop) | DesktopToday |
| Log a dose | DoseDetail |
| My medications | Medications |
| Add medication | AddMedication |
| Medication detail | MedDetail |
| Insights (V1.5) | Insights |
| Doctor report (V1.5) | Report |
| Welcome / sign in | Welcome |
| Turn on reminders | EnableReminders |
| Settings | Settings |
| Drug details (V2) | DrugInfo |
| Scan the DIN (V2) | ScanDin, ScanConfirm |
| Pharmacies near you (V3) | Pharmacies |
| Cek mascot | Cek, CekKit, MascotCek |
