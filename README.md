# Football Stats App

A full-stack web application that displays 2022 FIFA World Cup team statistics. The primary purpose of this project is to demonstrate information security best practices in a Node.js/React/PostgreSQL stack.

> **Status**: Complete. All planned security features are implemented — authentication, session management, CSRF protection, and input validation middleware.

---

## Architecture

```
┌─────────────────────┐        HTTPS         ┌─────────────────────┐
│   React Front-End   │ ◄──────────────────► │   Node.js / Express │
│   (port 3000)       │                       │   API (port 8000)   │
└─────────────────────┘                       └──────────┬──────────┘
                                                         │ pg (node-postgres)
                                              ┌──────────▼──────────┐
                                              │   PostgreSQL         │
                                              │   (Docker, port 5432)│
                                              └─────────────────────┘
```

### Components

| Component | Location | Technology |
|---|---|---|
| Front-end | `/football-app/src/` | React 18 |
| Login page | `/football-app/src/LoginPage.js` | React 18, Passport.js session |
| Register page | `/football-app/src/RegisterPage.js` | React 18 |
| Team search | `/football-app/src/teamSearch.js` | React 18 |
| API server | `/api/app.js` | Node.js, Express 4 |
| Database | Docker container | PostgreSQL 13 |
| DB schema + seed | `/api/init_db.js` | node-postgres (`pg`) |
| DB queries | `/api/query_db.js` | node-postgres (`pg`) |
| Auth routes | `/api/auth.js` | Passport.js LocalStrategy, Argon2id |
| Data source | FotMob unofficial API (`data.fotmob.com`) | `request` with gzip decompression |

### Data Flow

1. On server start, `init_db.js` fetches 2022 World Cup team stats from `data.fotmob.com` and populates the PostgreSQL database. Tables are truncated and reloaded on each run. The `session` table is created if it does not already exist; registered user accounts in the `auth` table are preserved across restarts.
2. The user navigates to `http://localhost:3000`. React checks `/auth/status` — unauthenticated users are redirected to `/login`.
3. On login, credentials are POSTed to `/auth/login`. Passport.js verifies the password against the Argon2id hash stored in the `auth` table and establishes a session stored in PostgreSQL via `connect-pg-simple`.
4. On mount, each authenticated page fetches a CSRF token from `/auth/csrf-token` and includes it as an `x-csrf-token` header on all subsequent state-changing POST requests.
5. As the user types in the search box, the React front-end sends a GET request to `/getTeam` — but only after passing client-side validation (`teamSearch.js`: max 15 characters, letters only).
6. On Submit, a POST request is sent to `/getTeamData` with the search text in the request body and the CSRF token in the header.
7. The API queries the database via `query_db.js` using the **read-only** `reader` PostgreSQL user and parameterized queries, then returns the result as JSON.

### Database Users

Three PostgreSQL users are created by `postgres_init.sql` at container build time:

| User | Role | Used by |
|---|---|---|
| `reader` | SELECT only on `football_schema` | `query_db.js` — all runtime data queries and user lookups |
| `writer` | SELECT, INSERT, UPDATE, DELETE on `football_schema` | `init_db.js` — DB init; `auth.js` — account registration; `app.js` — session store |
| `remote` | Superuser | pgAdmin / direct DB inspection |

---

## Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/)
- [Node.js](https://nodejs.org/) (v18+)
- [pgAdmin](https://www.pgadmin.org/) *(optional — for inspecting the database)*
- [Postman](https://www.postman.com/) *(optional — for testing API endpoints)*

---

## Getting Started

### 1. Start Docker Desktop

Open Docker Desktop and make sure the daemon is running before proceeding.

### 2. Build and run the PostgreSQL container

Navigate to the root of this project (where `Dockerfile_db` lives) and run:

```bash
docker build -f ./Dockerfile_db .
```

Copy the image ID from the output, then start the container:

```bash
docker run -d --name postgres-docker -p 5432:5432 <image_id>
```

Confirm the container is running in Docker Desktop under the **Containers** tab.

### 3. Start the API server

```bash
cd api
node app.js
```

This will:
- Connect to the PostgreSQL container
- Create the schema and tables (if they don't already exist)
- Scrape the latest stats from FotMob and populate the database
- Start the HTTPS server on port 8000

### 4. Start the React front-end

```bash
cd football-app
npm start
```

Open your browser to **http://localhost:3000**. You will be redirected to the login page. Use the registered credentials or create a new account via `/register`.

---

## HTTPS Certificate

The API server uses a **self-signed certificate** (`/api/security/cert.pem`). Browsers will show a security warning the first time you connect after starting the server, or after the certificate expires.

**To allow the certificate in your browser:**

1. Open a new browser tab and navigate to `https://localhost:8000`
2. You will see a security warning — click **Advanced** → **Proceed to localhost (unsafe)**
3. Return to `http://localhost:3000` — API calls will now succeed

You can confirm the certificate status in the browser's **Network** tab → click the OPTIONS preflight request → **Security** tab.

> **Note**: In a production environment, replace the self-signed certificate with one issued by a trusted CA (e.g. [Let's Encrypt](https://letsencrypt.org/)). Alternatively, configure a local CA with [step-ca](https://smallstep.com/docs/step-ca/) to simulate a proper trust chain locally.

---

## Optional: Verifying the Database

### pgAdmin

1. Open pgAdmin and add a new server connection
2. Get the container's IP address from Docker Desktop: **Containers** → `postgres-docker` → **Inspect** → `NetworkSettings.IPAddress`
3. Enter that IP as the **Host address** under **Connection**

### Postman

Import the **Football Tests** collection and run requests against `https://localhost:8000`.

---

## Security Requirements

This project is intended to demonstrate the following information security best practices:

| Requirement | Status | Implementation |
|---|---|---|
| **Input validation** | ✅ Implemented | `teamSearch.js` `validateStr()` enforces a 15-character max length and rejects non-alphabetic characters before any API call is made |
| **Parameterized SQL queries** | ✅ Implemented | `query_db.js` uses `node-postgres` parameterized queries (`WHERE teamname LIKE $1`) — user input is never interpolated into SQL strings |
| **Principle of least privilege** | ✅ Implemented | Runtime queries use the `reader` user (SELECT only); the `writer` user is used exclusively by `init_db.js` at startup; schema-level grants are applied in both cases |
| **HTTP method safety** | ✅ Implemented | `/getTeamData` (the only endpoint that accepts user search input) uses POST; no GET endpoint performs a database state change |
| **HTTPS enforced** | ✅ Implemented | Express is mounted on an `https.createServer` instance; all client–server traffic is TLS-encrypted (see certificate note above) |
| **Authentication** | ✅ Implemented | Passport.js `LocalStrategy` with PostgreSQL-backed sessions (`connect-pg-simple`); `/auth/login`, `/auth/logout`, `/auth/register`, `/auth/status` routes; protected routes on both front-end (`ProtectedRoute`) and back-end (`isAuthenticated` middleware) |
| **CSRF protection** | ✅ Implemented | `csrf-csrf` double-submit cookie pattern; CSRF token fetched on mount in `LoginPage`, `RegisterPage`, and `TeamSearch`; included as `x-csrf-token` header on all state-changing POST requests |
| **Secure password storage** | ✅ Implemented | Passwords hashed with **Argon2id** via [`node-argon2`](https://github.com/ranisalt/node-argon2) — the algorithm recommended by OWASP for new applications; seed user password hashed at `init_db.js` runtime |
| **Input validation middleware** | ✅ Implemented | `express-validator` on all four endpoints — `/auth/register` (username: alphanumeric, max 30; password: min 8), `/auth/login` (username + password: notEmpty, max 30), `/getTeam` (query param: notEmpty, max 15, alpha), `/getTeamData` (body: notEmpty, max 15, alpha); returns 422 with generic message on failure |

---

## Features

- [x] Passport.js integration for session management
- [x] Login / logout
- [x] Account creation with Argon2id password hashing
- [x] CSRF token implementation
- [x] Input validation middleware (`express-validator`)
