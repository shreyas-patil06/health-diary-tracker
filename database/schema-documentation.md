# Health Diary Tracker — Database Schema Documentation

Schema file: `database/health_diary_tracker.sql` (MySQL 8.0+ / InnoDB / `utf8mb4_unicode_ci`)

## Safety Policy (`ddl-auto=validate`)

The Spring Boot backend in `backend/` runs with:

```properties
spring.jpa.hibernate.ddl-auto=validate
```

Hibernate validates entity mappings against the existing MySQL schema at startup and **never** drops, alters, truncates, or seeds tables automatically.

If you connect to an existing MySQL database whose table or column names differ from the specification below, inspect the differences first and write an explicit SQL migration before changing JPA mappings.

## Tables (9)

### 1. `users`
- **Primary Key:** `id` (`BIGINT UNSIGNED AUTO_INCREMENT`)
- **Unique Keys:** `uq_users_email (email)`
- **Indexes:** `idx_users_role_active (role, is_active)`
- **Key Columns:** `full_name`, `email`, `phone`, `password_hash` (BCrypt), `role ENUM('USER','ADMIN')`, `is_active`, `accepted_terms`, `created_at`, `updated_at`

### 2. `user_profiles`
- **Primary Key:** `id`
- **Foreign Keys:** `fk_profiles_user (user_id → users.id ON DELETE CASCADE)`
- **Unique Keys:** `uq_profiles_user (user_id)` (1-to-1 with `users`)
- **Key Columns:** `date_of_birth`, `gender`, `height_cm`, `weight_kg`, `blood_group`, `address`, `profile_photo_url (LONGTEXT)`, `email_notifications`, `browser_notifications`, `updated_at`

### 3. `vital_signs`
- **Primary Key:** `id`
- **Foreign Keys:** `fk_vitals_user (user_id → users.id ON DELETE CASCADE)`
- **Indexes:** `idx_vitals_user_measured (user_id, measured_at DESC)`
- **Key Columns:** `type ENUM('BLOOD_PRESSURE','HEART_RATE','TEMPERATURE','BLOOD_SUGAR','WEIGHT_HEIGHT')`, `systolic`, `diastolic`, `heart_rate`, `temperature`, `temp_unit ENUM('C','F')`, `blood_sugar`, `sugar_unit`, `sugar_type ENUM('FASTING','POST_MEAL','RANDOM')`, `weight_kg`, `height_cm`, `bmi`, `notes`, `measured_at`, `created_at`, `updated_at`

### 4. `medications`
- **Primary Key:** `id`
- **Foreign Keys:** `fk_meds_user (user_id → users.id ON DELETE CASCADE)`
- **Indexes:** `idx_meds_user_active (user_id, is_active)`
- **Key Columns:** `name`, `category`, `dosage`, `dosage_unit`, `frequency`, `timing`, `start_date`, `end_date`, `instructions`, `notes`, `is_active`, `created_at`, `updated_at`

### 5. `medication_reminders`
- **Primary Key:** `id`
- **Foreign Keys:**
  - `fk_reminders_user (user_id → users.id ON DELETE CASCADE)`
  - `fk_reminders_med (medication_id → medications.id ON DELETE CASCADE)`
- **Unique Keys:** `uq_med_reminder_time (medication_id, reminder_time)`
- **Indexes:** `idx_reminders_user (user_id, is_enabled)`

### 6. `medication_history`
- **Primary Key:** `id`
- **Foreign Keys:**
  - `fk_history_user (user_id → users.id ON DELETE CASCADE)`
  - `fk_history_med (medication_id → medications.id ON DELETE CASCADE)`
  - `fk_history_reminder (reminder_id → medication_reminders.id ON DELETE SET NULL)`
- **Unique Keys:** `uq_reminder_date (reminder_id, scheduled_date)`
- **Indexes:** `idx_med_history_user_date (user_id, scheduled_date DESC)`
- **Key Columns:** `scheduled_date`, `scheduled_time`, `status ENUM('TAKEN','SKIPPED','MISSED')`, `notes`, `recorded_at`

### 7. `contact_messages`
- **Primary Key:** `id`
- **Indexes:** `idx_contact_read (is_read, created_at DESC)`
- **Key Columns:** `name`, `email`, `subject`, `message (TEXT)`, `is_read`, `created_at`

### 8. `password_reset_tokens`
- **Primary Key:** `id`
- **Foreign Keys:** `fk_reset_user (user_id → users.id ON DELETE CASCADE)`
- **Unique Keys:** `uq_reset_token_hash (token_hash)`
- **Key Columns:** `token_hash CHAR(64)` (SHA-256 hex digest — raw tokens are never stored), `expires_at`, `used_at`, `created_at`

### 9. `activity_logs`
- **Primary Key:** `id`
- **Foreign Keys:** `fk_activity_user (user_id → users.id ON DELETE SET NULL)`
- **Indexes:** `idx_activity_user_created (user_id, created_at DESC)`
- **Privacy Rule:** Descriptions deliberately omit personal vital sign readings and medication names so administrative audit views remain privacy-safe.

## Roles & Access Rules
- Only two roles exist: `USER` and `ADMIN`.
- Every user-owned query filters strictly by the authenticated user's `id` (`user_id`).
- `ADMIN` endpoints expose account metadata, status controls, contact inbox messages, and aggregate counts only — never personal health readings or medication details.
