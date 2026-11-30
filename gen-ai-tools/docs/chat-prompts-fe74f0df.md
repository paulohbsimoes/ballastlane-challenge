# Prompts Used

- **Date:** 2026-11-30

---

## Typed Prompts

1. **`15:01:27`** *(mentioned `initial-requirements.md`)*
   > lets make a spec for the requirements at @[initial-requirements.md], initially im thinking of using node for the backend and maybe a small framework for the frontend, not sure we need react, maybe something simpler, make an overview of the alternatives

2. **`15:07:49`**
   > lets take an clean arch + vertical slices approach, every use case should have its own folder with related code, of course we can have common structures between the verticals, our crosscut

3. **`15:08:33`**
   > looks good

4. **`15:09:05`**
   > looks good

5. **`15:09:42`**
   > looks good

6. **`15:12:34`**
   > looks good, go ahead

7. **`15:21:54`**
   > lets do 1

8. **`15:55:21`**
   > before that, lets run the project so i can live test it

9. **`16:02:29`** *(attached screenshot `uploaded_media_1796065349434.png`)*
   > lets make this production ready, remove demo relate stuff, like that one in the screenshot

10. **`16:14:56`** *(mentioned `GENAI.md`)*
    > I just finished writing the file answering the gen ai questions, can you double check if something is ambiguous or could be improved? @[GENAI.md]

11. **`16:17:35`**
    > go ahead

12. **`16:19:44`**
    > no, i prefer my handwritten version, lets keep it, and if needed they will ask me on the interview

13. **`16:20:31`**
    > lets commit peding work and merge to main

14. **`16:22:19`**
    > push it

---

## Interactive Multiple-Choice Answers (between Prompt #1 and #2)

- **Frontend direction (`15:03:11`):** `(Recommended) Alpine.js static UI served by Node (no build step, consumes the JSON REST API)`
- **Persistence (`15:03:32`):** `(Recommended) SQLite (file-backed, zero external setup, real SQL & foreign keys, easy in-memory DB for tests)`
- **User association & auth (`15:04:16`):** `(Recommended) Lightweight JWT auth (register/login + seeded demo users) with per-user task ownership checks`
- **Deliverable scope (`15:05:03`):** `Working app only (standard README with setup & API usage, no GenAI challenge narrative)`
- **Backend approach (`15:06:04`):** `(Recommended) Option A: Express 5 + TypeScript + Zod + node:sqlite`
