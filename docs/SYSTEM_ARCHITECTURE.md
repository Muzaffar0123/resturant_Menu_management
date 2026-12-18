# System Architecture

## Overview

Menu Cloud uses React/Vite for administration and public displays, Express for REST/SSE APIs, PostgreSQL for persistent state, and private AWS S3 for deployed menu images. Local Docker uses S3Mock through the same S3 client interface.

```mermaid
flowchart LR
  Admin[Administrator Browser] --> Nginx
  Display[Public Display] --> Nginx
  Nginx --> Frontend[React/Vite]
  Nginx --> API[Express API]
  API --> Postgres[(PostgreSQL)]
  API --> Storage[S3 or Local Dev Storage]
  API -->|SSE events| Display
```

## Components

- Frontend: React, React Router, Axios, Tailwind CSS.
- Backend: Node.js ES modules, Express, JWT, bcrypt, Multer.
- Database: PostgreSQL with sequence-generated restaurant codes and migrations.
- Real-time: per-restaurant SSE channels with polling fallback.
- Reverse proxy: Nginx routes frontend, API, uploads, and SSE streams.
- Deployment: Docker Compose with persistent PostgreSQL volume.

## Request flow

1. Administrator logs in through `/api/auth/login`.
2. JWT is stored as an HttpOnly secure cookie.
3. Protected restaurant/menu operations pass authentication middleware.
4. Menu upload is validated, stored, and recorded in PostgreSQL.
5. The backend publishes an SSE event for only the uploaded restaurant code.
6. Public display polling/SSE fetches the active menu and updates the image.

## Cloud topology

Production deployment is intended for an Ubuntu VM with Docker Compose and Nginx. PostgreSQL may run in Compose or a managed PostgreSQL service. AWS S3 is selected for menu objects. CloudWatch and EC2 security groups must be configured on the target VM before live deployment is claimed.
