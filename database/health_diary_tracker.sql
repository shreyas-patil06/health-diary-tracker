-- ============================================================
-- PROJECT 103: HEALTH DIARY TRACKER
-- MySQL 8.0+ / MySQL Workbench Compatible Database Schema
-- ============================================================

CREATE DATABASE IF NOT EXISTS health_diary_tracker
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE health_diary_tracker;

-- 1. USERS
CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL,
  phone VARCHAR(24) NOT NULL DEFAULT '',
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('USER', 'ADMIN') NOT NULL DEFAULT 'USER',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  accepted_terms TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role_active (role, is_active)
) ENGINE=InnoDB;

-- 2. USER PROFILES
CREATE TABLE IF NOT EXISTS user_profiles (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  date_of_birth DATE NULL,
  gender VARCHAR(40) DEFAULT '',
  height_cm DECIMAL(5,2) NULL,
  weight_kg DECIMAL(5,2) NULL,
  blood_group VARCHAR(10) DEFAULT '',
  address VARCHAR(300) DEFAULT '',
  profile_photo_url LONGTEXT NULL,
  email_notifications TINYINT(1) NOT NULL DEFAULT 1,
  browser_notifications TINYINT(1) NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_profiles_user (user_id),
  CONSTRAINT fk_profiles_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 3. VITAL SIGNS
CREATE TABLE IF NOT EXISTS vital_signs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  type ENUM('BLOOD_PRESSURE', 'HEART_RATE', 'TEMPERATURE', 'BLOOD_SUGAR', 'WEIGHT_HEIGHT') NOT NULL,
  systolic SMALLINT UNSIGNED NULL,
  diastolic SMALLINT UNSIGNED NULL,
  heart_rate SMALLINT UNSIGNED NULL,
  temperature DECIMAL(5,2) NULL,
  temp_unit ENUM('C', 'F') DEFAULT 'C',
  blood_sugar DECIMAL(6,2) NULL,
  sugar_unit ENUM('mg/dL', 'mmol/L') DEFAULT 'mg/dL',
  sugar_type ENUM('FASTING', 'POST_MEAL', 'RANDOM') NULL,
  weight_kg DECIMAL(5,2) NULL,
  height_cm DECIMAL(5,2) NULL,
  bmi DECIMAL(4,1) NULL,
  notes VARCHAR(500) DEFAULT '',
  measured_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_vitals_user_measured (user_id, measured_at DESC),
  CONSTRAINT fk_vitals_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 4. MEDICATIONS
CREATE TABLE IF NOT EXISTS medications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(140) NOT NULL,
  category VARCHAR(80) NOT NULL DEFAULT 'General',
  dosage VARCHAR(40) NOT NULL,
  dosage_unit VARCHAR(30) NOT NULL DEFAULT 'mg',
  frequency VARCHAR(80) NOT NULL DEFAULT 'Once daily',
  timing VARCHAR(80) NOT NULL DEFAULT 'Morning',
  start_date DATE NOT NULL,
  end_date DATE NULL,
  instructions VARCHAR(300) DEFAULT '',
  notes VARCHAR(500) DEFAULT '',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_meds_user_active (user_id, is_active),
  CONSTRAINT fk_meds_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 5. MEDICATION REMINDERS
CREATE TABLE IF NOT EXISTS medication_reminders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  medication_id BIGINT UNSIGNED NOT NULL,
  reminder_time TIME NOT NULL,
  days_label VARCHAR(60) NOT NULL DEFAULT 'Daily',
  is_enabled TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_med_reminder_time (medication_id, reminder_time),
  KEY idx_reminders_user (user_id, is_enabled),
  CONSTRAINT fk_reminders_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_reminders_med FOREIGN KEY (medication_id) REFERENCES medications (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 6. MEDICATION HISTORY
CREATE TABLE IF NOT EXISTS medication_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  medication_id BIGINT UNSIGNED NOT NULL,
  reminder_id BIGINT UNSIGNED NULL,
  scheduled_date DATE NOT NULL,
  scheduled_time TIME NOT NULL,
  status ENUM('TAKEN', 'SKIPPED', 'MISSED') NOT NULL,
  notes VARCHAR(300) DEFAULT '',
  recorded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_reminder_date (reminder_id, scheduled_date),
  KEY idx_med_history_user_date (user_id, scheduled_date DESC),
  CONSTRAINT fk_history_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_history_med FOREIGN KEY (medication_id) REFERENCES medications (id) ON DELETE CASCADE,
  CONSTRAINT fk_history_reminder FOREIGN KEY (reminder_id) REFERENCES medication_reminders (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 7. CONTACT MESSAGES
CREATE TABLE IF NOT EXISTS contact_messages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL,
  subject VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_contact_read (is_read, created_at DESC)
) ENGINE=InnoDB;

-- 8. PASSWORD RESET TOKENS
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_reset_token_hash (token_hash),
  CONSTRAINT fk_reset_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 9. ACTIVITY LOGS
CREATE TABLE IF NOT EXISTS activity_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NULL,
  action VARCHAR(80) NOT NULL,
  category VARCHAR(40) NOT NULL,
  description VARCHAR(400) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_activity_user_created (user_id, created_at DESC),
  CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Admin creation procedure (supply a BCrypt hash generated by Spring Security BCryptPasswordEncoder)
-- INSERT INTO users (full_name, email, phone, password_hash, role, is_active, accepted_terms)
-- VALUES ('System Administrator', 'admin@example.com', '', '<BCRYPT_HASH_HERE>', 'ADMIN', 1, 1);
