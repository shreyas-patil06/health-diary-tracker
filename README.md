# Health Diary Tracker (Project 103)

Personal health companion for tracking vital signs, managing medications, configuring daily reminders, monitoring health history, and exporting PDF reports.

## Runtime Note

Because the AI Studio live preview environment supports Node.js / Vite / Express (and does not include a Java JDK, Maven, or MySQL daemon), the **live interactive web application** runs on:

- **Frontend:** React + Vite + Tailwind CSS + Chart.js + jsPDF
- **Backend:** Express REST API (`server.ts`) using `mysql2` connection pooling (`config/db.js`), scrypt password hashing, signed sessions in MySQL mode (so no extra `user_sessions` table is created in MySQL), role-based access control (`USER` and `ADMIN`), parameterized SQL, Zod validation, and full ownership checks
- **Database:** Connects directly to your existing **MySQL Workbench** database (`health_diary_tracker`, 9 tables) when `DB_HOST`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` are set in `.env`. When MySQL is unset or unreachable in this cloud sandbox (unless `DB_DRIVER=mysql` is set), it falls back to the embedded SQLite preview file (`data/health_diary_tracker.sqlite`).

For local Java + MySQL deployment and submission with **MySQL Workbench**, the complete **Java 21 + Spring Boot 3.3 + Spring Data JPA + Spring Security + MySQL** backend is provided in `backend/`, along with the MySQL 8 DDL script (`database/health_diary_tracker.sql`) and schema guide (`database/schema-documentation.md`).

> **Important:** Because this sandbox container does not include Java, Maven, or a running MySQL server, live MySQL Workbench connectivity and the Java backend were **not** executed inside this environment. Run them locally using the commands below.

## Included Modules

1. **Public Landing Page**: Template-aligned floating navigation, interactive Health Diary hero illustration, Chart.js sample monitoring showcase, medication care, workflow, dashboard preview, benefits, FAQ accordion, database-backed Contact form, and Privacy/Terms modals.
2. **Authentication**: User registration, login with Remember Me, forgot/reset password flow, separate Admin portal with first-run Admin setup form when `ADMIN_SETUP_PASSWORD` is unset.
3. **User Dashboard**: Dashboard Home (live KPIs, schedule, Chart.js trends, recent activities), My Profile (photo upload, auto age & BMI), Vital Signs CRUD (BP, Heart Rate, Temp C/F, Blood Sugar, Weight/Height), Medications CRUD, Medication Reminders (multi-time, update/toggle/delete, browser notifications, Taken/Skipped/Missed history CRUD), Health History, Health Reports (Chart.js + PDF export), Settings, and Logout.
4. **Admin Dashboard**: Overview metrics, Manage Users (search, filter, activate/deactivate, delete), privacy-safe User Details (account info & counts only — no personal health readings), Contact Messages inbox, System Reports, and Settings.

## Connecting Node.js + Express to MySQL Workbench

1. Open **MySQL Workbench** and make sure your `health_diary_tracker` database exists (execute `database/health_diary_tracker.sql` once if you haven't created the 9 tables yet).
2. Copy `.env.example` to `.env` (never commit `.env` to Git) and fill in your local credentials:
   ```env
   DB_DRIVER=mysql
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=your_mysql_user
   DB_PASSWORD=your_mysql_password
   DB_NAME=health_diary_tracker
   SESSION_SECRET=replace_with_a_long_random_secret
   ```
3. Install dependencies and start the server:
   ```bash
   npm install
   npm run dev
   ```
   On startup, `server.ts` tests the `mysql2` pool from `config/db.js`, verifies all 9 existing tables without creating or altering any tables, and serves both the API and frontend on `http://localhost:3000`.

### Environment Variables (`.env`)

- `DB_DRIVER` (optional): Set to `mysql` locally to fail fast if MySQL is unreachable instead of falling back to SQLite.
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_USE_SSL`: MySQL connection settings read by `config/db.js`.
- `SESSION_SECRET` (recommended in MySQL mode): Random secret used to sign HMAC-SHA256 session tokens without adding extra tables to MySQL.
- `ADMIN_EMAIL` / `ADMIN_SETUP_PASSWORD` (optional): Automatically creates/syncs the admin account. If left unset, visit the **Admin** tab on the login screen to claim the initial administrator account.
- `DATABASE_PATH` (optional): Custom path for the SQLite preview fallback database file.
- `ALLOWED_ORIGINS` (optional): CORS configuration for `backend/`.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (optional): For outgoing password reset emails.

## Running the Java Spring Boot Backend (`backend/`)

1. Open **MySQL Workbench** and connect to your MySQL 8 server.
2. Execute `database/health_diary_tracker.sql` (or point the env vars at your existing compatible schema — `ddl-auto=validate` will **never** alter or drop existing tables).
3. Export your database credentials (never commit secrets):
   ```bash
   export DB_HOST=localhost
   export DB_PORT=3306
   export DB_NAME=health_diary_tracker
   export DB_USERNAME=your_mysql_user
   export DB_PASSWORD=your_mysql_password
   export ALLOWED_ORIGINS=http://localhost:3000
   ```
4. From the `backend/` directory, run the test suite and start the server:
   ```bash
   mvn test
   mvn spring-boot:run
   ```
   The API starts on `http://localhost:8080`.

