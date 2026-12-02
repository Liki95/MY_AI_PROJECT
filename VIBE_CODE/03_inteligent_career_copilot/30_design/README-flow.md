# User Flow

```mermaid
flowchart TD

    A[Find LinkedIn Job]

    A --> B[Copy LinkedIn Job URL]

    B --> C[Save Job]

    C --> D[Review Job Description]

    D --> E[Select Master Resume]

    E --> F[Create Job-Specific Resume Version]

    F --> G[Customize Resume Notes]

    G --> H[Attach Resume To Job]

    H --> I[Open LinkedIn Job]

    I --> J[Apply Manually]

    J --> K[Move To Applied]

    K --> L[Follow-Up]

    L --> M[Interview Scheduled]

    M --> N[Open Job-Specific Interview Workspace]

    N --> O[Review Job Description]

    N --> P[Review Resume Used]

    N --> Q[Technical Questions Based On Role]

    N --> R[Behavioral Questions]

    N --> S[Relevant Project Experiences]

    N --> T[Company Research & Notes]

    N --> U[Job-Specific Mock Interview]

    N --> V[Interview Notes]

    V --> W[Interview Completed]

    W --> X{Interview Outcome}

    X -->|Next Round| Y[Next Interview Round]

    Y --> N

    X -->|Offer| Z[Offer Received]

    X -->|Rejected| AA[Rejected]

    Z --> AB[Resume Analytics]

    AA --> AB[Resume Analytics]

    AB --> AC[Career Analytics]
```