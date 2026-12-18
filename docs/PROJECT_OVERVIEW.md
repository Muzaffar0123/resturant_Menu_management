# Project Overview

## Introduction

Menu Cloud is a cloud-oriented multi-restaurant digital menu management system. Administrators manage restaurants, subscriptions, menus, and live public displays from a protected React dashboard.

## Objectives

- Centralize restaurant and menu management.
- Generate unique restaurant display codes safely.
- Upload, replace, and track menu images.
- Update each restaurant display in near real time.
- Separate public display access from administrator APIs.
- Provide Docker-based local deployment and cloud-ready infrastructure.

## Functional requirements

- Administrator login and logout.
- Restaurant add, view, edit, delete, search, filter, status, and subscription control.
- Menu upload, preview, replacement, history, and active-menu control.
- Public restaurant display URLs.
- Restaurant-specific SSE notifications with polling fallback.
- Real database-backed dashboard and activity information.

## Non-functional requirements

- Responsive React UI.
- Secure JWT/bcrypt authentication.
- Parameterized PostgreSQL queries.
- File type and size validation.
- Containerized services and persistent data.
- Health checks and controlled public ports.
- Clear audit, testing, security, and deployment documentation.

## Implemented architecture

Presentation: React/Vite and public display pages.
Application: Express REST/SSE services.
Data: PostgreSQL with migrations and object-storage abstraction.
Infrastructure: Docker Compose, Nginx, persistent PostgreSQL/menu volumes.

## Current verification scope

Local Docker verification has confirmed login, database health, menu upload/history, public display payload, REST001 display rendering, REST002 no-menu isolation, pagination, subscription dates, activity logs, and SSE routes. AWS and EC2 resources require credentials and were not claimed as deployed.
