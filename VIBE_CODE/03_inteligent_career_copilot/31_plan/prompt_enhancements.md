Let's proceed with implementation.

Final Architecture Decisions

1. Resume Storage

Use Firebase Cloud Storage for storing resume PDF/DOCX files and any future attachments.

Store only metadata and file references in Firestore.

Do not store binary files directly in Firestore documents.

2. Authentication

Use Firebase Authentication with Google Sign-In.

Support:

- Google Login
- Auto Login
- Session Persistence
- Sign Out

Each authenticated user must have an isolated workspace.

3. Synchronization Architecture

Implementation Architecture:

Vercel
+
Firebase Authentication
+
Firestore
+
Firebase Storage
+
IndexedDB Cache

Firestore will act as the cloud source of truth.

IndexedDB remains the primary local cache and enables offline-first behavior.

Users should be able to:

- Start on Laptop
- Continue on Mobile
- Continue on Tablet

with automatic synchronization.

4. Guest Mode

Keep Guest Mode as the default experience.

Users should be able to use the application immediately without login.

Display:

"Sign in with Google to sync across devices"

When local data exists and a user signs in for the first time, provide:

- Merge Local Data
- Discard Local Data

5. AI Provider Strategy

Do NOT use any shared Gemini or OpenAI API keys for review users.

Default AI Provider:

Ollama

The project already contains Ollama configuration in the environment setup.

Use the existing Ollama configuration from the project.

Default Endpoint:

http://localhost:11434

Recommended Models:

- llama3.2
- qwen3
- deepseek-r1
- mistral

If Ollama is unavailable:

Display setup guidance and allow users to configure another provider.

6. Optional Personal AI Providers

Support the following optional providers:

- Gemini
- OpenAI
- Groq
- DeepSeek

These providers are optional.

Users may configure their own API keys.

7. Gemini Configuration

Support two Gemini modes:

A. Personal Gemini Key

- User enters Gemini API key
- Stored locally on device
- Never synchronized
- Never stored in Firestore

B. Future Platform Gemini

Architecture should support it later but do not implement now.

8. Provider Synchronization Rules

Synchronize:

- Active Provider
- Selected Model
- Temperature
- Provider Preferences

Do NOT Synchronize:

- Gemini API Key
- OpenAI API Key
- Groq API Key
- DeepSeek API Key

Provider secrets must remain device-local.

9. Fallback Strategy

If a configured provider fails:

- Missing API key
- Invalid API key
- Network issue

Prompt the user to:

- Configure provider
OR
- Switch back to Ollama

Ollama should remain the primary fallback provider.

10. Preserve Existing Product Features

Preserve existing implementation and UI.

Do not redesign major screens.

Keep:

- Dashboard
- Job Tracker
- Kanban Board
- Resume Management & Job-Specific Resume Workspace
- Job-Specific Interview Workspace
- Tasks
- Analytics
- Existing Mobile UX

11. Implementation Priority

Phase 1 (Implement Now)

- Firebase Authentication
- Firestore Sync
- Firebase Storage
- IndexedDB Cache
- Google Sign-In
- Guest Mode
- Ollama Provider
- Personal Gemini Provider
- Multi-device Synchronization

Phase 2 (Prepare Architecture Only)

- OpenAI
- Groq
- DeepSeek

Only create abstraction interfaces for future providers.

Do not spend implementation effort on these providers during the current migration.

12. Refactoring Requirement

Refactor the existing implementation.

Do NOT rebuild the application.

Preserve:

- Existing routes
- Existing screens
- Existing UX
- Existing job-centric architecture
- Existing resume architecture
- Existing interview workspace architecture

Change only:

- Authentication
- Sync infrastructure
- Storage architecture
- AI provider infrastructure

Please provide an implementation plan first, then proceed incrementally.