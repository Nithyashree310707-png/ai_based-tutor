# CodeSage

CodeSage is an AI-powered Socratic tutor for learning unfamiliar public GitHub repositories. Paste a repository URL, browse its README and source code, generate a grounded project overview, and learn through one-question-at-a-time Socratic dialogue with progressive hints and an end-of-session learning summary.

## Features
- **Repository Import & Explorer**: Browse the file tree, README, and syntax-highlighted, line-numbered source code.
- **AI Project Overview**: Generates a grounded summary, tech stack, architecture notes, and clickable entry-point files.
- **Socratic Tutor**: Guides you with one question per turn, citing real files and line numbers from the code in view.
- **Progressive Hints & Evaluation**: 3-level escalating hints (`Nudge` -> `Clue` -> `Explanation`) and answer evaluation with misconception feedback.
- **Learning Summary**: Summarizes concepts covered, files inspected, misconceptions addressed, and recommended next steps.

## Setup
1. **Server**:
   - `cd server && npm install`
   - Create `server/.env` with `GEMINI_API_KEY=your_key_here`
   - `npm run dev` (or `npm test` to run unit tests)
2. **Client**:
   - `cd client && npm install`
   - `npm run dev`
