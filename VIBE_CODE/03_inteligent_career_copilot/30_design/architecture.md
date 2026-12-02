# Cloud-Synced Architecture

```mermaid
flowchart LR

    User[User]

    User --> React[React + Vite]

    React --> FirebaseAuth[Firebase Authentication]

    React --> Firestore[(Firestore)]

    React --> IndexedDB[(IndexedDB Cache)]

    Firestore <--> IndexedDB

    React --> Jobs

    React --> ResumeLibrary

    React --> JobResume

    React --> InterviewWorkspace

    React --> Tasks

    React --> Analytics

    React --> AISettings

    AISettings --> Gemini

    AISettings --> OpenAI

    AISettings --> Groq

    AISettings --> Ollama
```