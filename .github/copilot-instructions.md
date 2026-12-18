Project: Multi-Restaurant Digital Menu System
Stack

    Backend: Node.js (ES modules), Express, PostgreSQL (pg), JWT auth, bcrypt, multer, SSE
    Frontend: React (Vite), Tailwind CSS, React Router, Axios
    Deployment: Docker, Docker Compose, Nginx, cloud VM, cloud object storage

Rules

    Keep the structure: backend/src/{config,middleware,routes,controllers,services}
    Use async/await and try/catch. Return JSON with proper HTTP status codes.
    Use parameterised SQL queries only (no string concatenation).
    Never hard-code secrets. Read everything from process.env.
    Restaurant codes use the format REST001, REST002 (from a database sequence).
    Menu images go to cloud object storage with a unique object key per upload.
    Frontend: functional components, hooks, Tailwind utility classes, responsive design.
    Add short comments for every function.