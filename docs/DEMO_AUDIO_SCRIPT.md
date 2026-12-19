# Witness D — synthetic audio script (fictional)

Use this script to generate the synthetic witness recording for **CASE-001 · Warehouse Incident**.
Use a generic synthetic voice. Do not clone or imitate any real person's voice.

## Where the file goes

Save the recording as:

```
frontend/public/demo/case-001-witness-d.mp3
```

MP3 is preferred (plays in every browser). If you export WAV or M4A instead, change `src` and `mime`
for `EV-001-A1` in `frontend/src/demo/extras.ts`. Until the file exists, the Evidence page shows
"Recording not added yet" and still displays the transcript.

## Speaker

- Alias: **Witness D**
- Role: Night cleaner at Greenfield Warehouse (fictional)
- Tone: calm, natural, normal speaking pace
- Target length: about 22–25 seconds

## Script — read exactly

> I work as a night cleaner at Greenfield Warehouse.
>
> On the eighteenth of December, I saw the red delivery van come through the main gate at around half past eight in the evening.
>
> The warehouse door was open when it arrived, and there were three people near the loading area.
>
> I went back inside at about nine o'clock.

## Transcript with timestamps (already in the app)

| Start | Speaker | Text |
|---|---|---|
| 0:00 | Witness D | I work as a night cleaner at Greenfield Warehouse. |
| 0:04 | Witness D | On the eighteenth of December, I saw the red delivery van come through the main gate at around half past eight in the evening. |
| 0:12 | Witness D | The warehouse door was open when it arrived, and there were three people near the loading area. |
| 0:19 | Witness D | I went back inside at about nine o'clock. |

If your recording's pauses land at different times, update the `t` values (seconds) in
`WITNESS_D_TRANSCRIPT` in `frontend/src/demo/extras.ts` so clicking a line jumps to the right spot.

## Why this account is useful in the demo

- Reported time "around half past eight" is **approximate**. The timeline shows it as ≈ 8:30 PM: within
  30 minutes of Witnesses A and C (8:00 PM), but different from Witness B (10:00 PM).
- Door "open" and "three people" agree with Witnesses A and C and differ from Witness B.
- It is a transcript entered by a person — FactLens does not do automatic speech recognition.
