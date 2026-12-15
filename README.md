# Recallix

**Learn. Recall. Master.** Recallix turns study material into practice sessions, timed tests, flashcards and a record of learning progress. The workspace is available in Azerbaijani and English. The sample deck uses everyday Russian vocabulary.

## Run locally

Requires Node.js 24 and npm.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. The demo and manual mode work before Gemini is configured. For manual vocabulary imports, enter a pair per line as `term = meaning`. You can edit the concepts before saving a material. In Practice, choose **Local concept practice** to study without Gemini.

## Gemini

Set `GEMINI_API_KEY` and optionally `GEMINI_MODEL` in the server environment. The default model is `gemini-3.1-flash-lite`. The API route never sends the key to browsers. It validates JSON requests and responses using Zod, limits upload sizes, checks media signatures, times out provider requests, and uses a Netlify per-IP and per-domain rate limit. Apply provider-side quotas for a spending ceiling across visitors.

Text from PDF, DOCX, PPTX, XLSX, CSV, TXT and Markdown is read locally. JPG, PNG, WEBP and entirely image-based PDF documents are sent to Gemini only when the user chooses AI analysis and grants consent. The limit is 12 MB per local file, 4 MB per image or scanned PDF sent for analysis, five files per batch and 200 PDF pages. If a PDF combines selectable text and scanned pages, the selectable text is extracted locally. Upload the scanned pages as images to analyze their contents.

## Data and practice

- Dexie stores the profile, materials, originals, quiz attempts, flashcards, review schedule, collections and tutoring history in IndexedDB.
- LocalStorage stores language, theme, onboarding status and simple preferences. Recallix uses no external database, Supabase, authentication or admin panel.
- Practice provides feedback after each question. Exam mode tracks answers and flags and defers feedback until submission. Objective answers are scored locally and suitable written answers can use Gemini for evaluation.
- Mastery combines recent accuracy, difficulty, hints, and repeated recall across formats. Adaptive tests favor weaker concepts and adjust difficulty at the start of a session. Flashcards use a lightweight rating-based review schedule.
- Settings supports ZIP backups with original files, merge or replace restoration, and standalone exports for test results, flashcards and statistics. Browser storage is specific to the device and origin.
- Listening uses the browser's text-to-speech capability. Speaking uses browser speech recognition and evaluates transcribed content. Monaco supports editing coding answers. Recallix does not execute submitted code.

## Project layout

- `app/[[...section]]/` serves the public routes.
- `app/api/ai/` contains the Gemini server integration.
- `components/` contains landing, library, study, quiz and analytics screens.
- `lib/` contains the IndexedDB schema, upload readers, demo and learning algorithms.
- `netlify/edge-functions/` contains the edge rate-limit rule.

## Deployment

Connect the GitHub repository in Netlify using `main` as the production branch. Netlify's Next.js adapter uses the build settings in `netlify.toml`. Add `GEMINI_API_KEY` as a server-side secret in the project environment, specify `GEMINI_MODEL` if required, and trigger a new deployment. Git integration builds subsequent commits automatically.

## Tests

```sh
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` if you use a system Chromium. Tests use fictional study inputs and do not require a Gemini account. A configured deployment needs separate checks for real document and image analysis, generated questions, grading and tutoring.
