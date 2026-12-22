-- ============================================================
-- UNIC Academy — COMPLETE schema (idempotent: safe to re-run)
-- Works on a brand-new database (creates every table) AND on your old one
-- (CREATE ... IF NOT EXISTS + ADD COLUMN IF NOT EXISTS — nothing is dropped).
--
--  Structure     : programmes, academic_years, batches, subjects
--  Users & login : user_student, login_attempts, audit_log, enquiries
--  Exams         : exams, exam_images, exam_questions, answer_keys, uniqdata (raw submissions), exam_results, exam_question_stats
--  Academy       : classes, attendance_records (+ legacy attendance), timetable_slots, announcements, class_feedback, tasks, task_submissions
-- ============================================================

-- 1. PROGRAMMES — the group a student belongs to (JEE, NEET, Foundation …)
CREATE TABLE IF NOT EXISTS programmes (
  programme_id SERIAL PRIMARY KEY,
  code         VARCHAR(30)  NOT NULL UNIQUE,
  name         VARCHAR(150) NOT NULL,
  description  TEXT,
  active       BOOLEAN NOT NULL DEFAULT true,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1a. ACADEMIC STRUCTURE:  Programme (JEE) → Batch (JEE 2026-27 · Batch A) → students
CREATE TABLE IF NOT EXISTS academic_years (
  year_id    SERIAL PRIMARY KEY,
  name       VARCHAR(30) NOT NULL UNIQUE,                 -- e.g. 2026-27
  start_date DATE NOT NULL,
  end_date   DATE NOT NULL,
  is_current BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT academic_years_dates_check CHECK (end_date > start_date)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_academic_year_current ON academic_years (is_current) WHERE is_current;   -- only one current year

CREATE TABLE IF NOT EXISTS batches (
  batch_id     SERIAL PRIMARY KEY,
  programme_id INTEGER NOT NULL REFERENCES programmes(programme_id) ON DELETE CASCADE,
  year_id      INTEGER REFERENCES academic_years(year_id) ON DELETE SET NULL,
  code         VARCHAR(40)  NOT NULL UNIQUE,              -- e.g. JEE-2627-A
  name         VARCHAR(150) NOT NULL,
  start_date   DATE,
  end_date     DATE,
  capacity     INTEGER CHECK (capacity IS NULL OR capacity > 0),
  active       BOOLEAN NOT NULL DEFAULT true,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_batches_programme ON batches(programme_id);

CREATE TABLE IF NOT EXISTS subjects (
  subject_id SERIAL PRIMARY KEY,
  code       VARCHAR(30)  NOT NULL UNIQUE,
  name       VARCHAR(100) NOT NULL,
  active     BOOLEAN NOT NULL DEFAULT true
);

-- 1b. USERS — students, faculty and admins all live here (this is the login table)
-- std_id is generated automatically (UNIC + 2-digit year + 4-digit counter, e.g. UNIC261001) when you don't supply one.
CREATE SEQUENCE IF NOT EXISTS std_id_seq START 1001;

CREATE TABLE IF NOT EXISTS user_student (
  user_id       SERIAL PRIMARY KEY,
  name          VARCHAR(150) NOT NULL,
  email_id      VARCHAR(200) NOT NULL,
  std_id        VARCHAR(30)  DEFAULT ('UNIC' || to_char(now(), 'YY') || lpad(nextval('std_id_seq')::text, 4, '0')),
  mobile        VARCHAR(20),
  dob           DATE,
  class_name    VARCHAR(100),
  school_name   VARCHAR(200),
  school_id     VARCHAR(100),
  school_venue  VARCHAR(200),
  password      TEXT NOT NULL,                              -- bcrypt hash ($2…); legacy plain text is upgraded on first login
  user_role     VARCHAR(20) NOT NULL DEFAULT 'student',     -- student | faculty | admin
  active_status BOOLEAN NOT NULL DEFAULT true,              -- false = cannot log in
  programme_id  INTEGER REFERENCES programmes(programme_id) ON DELETE SET NULL,
  batch_id      INTEGER REFERENCES batches(batch_id) ON DELETE SET NULL,   -- the student's current batch (programme follows it automatically)
  guardian_name   VARCHAR(150),
  guardian_mobile VARCHAR(20),
  address       TEXT,                                       -- home address (needed when studying at home)
  study_mode    VARCHAR(10),                                -- online | hybrid | offline
  study_place   VARCHAR(10),                                -- centre | home   (for offline / hybrid)
  joined_on     DATE DEFAULT CURRENT_DATE,
  notes         TEXT,                                       -- staff-only remarks, never shown to the student
  notifications_seen_at TIMESTAMPTZ,                        -- drives the unread count on the student home
  last_login_at TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- bring an OLD user_student table up to date (all no-ops on a fresh database)
ALTER TABLE user_student
  ADD COLUMN IF NOT EXISTS school_id     VARCHAR(100),
  ADD COLUMN IF NOT EXISTS school_venue  VARCHAR(200),
  ADD COLUMN IF NOT EXISTS programme_id  INTEGER REFERENCES programmes(programme_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS batch_id      INTEGER REFERENCES batches(batch_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS guardian_name   VARCHAR(150),
  ADD COLUMN IF NOT EXISTS guardian_mobile VARCHAR(20),
  ADD COLUMN IF NOT EXISTS address        TEXT,
  ADD COLUMN IF NOT EXISTS study_mode     VARCHAR(10),
  ADD COLUMN IF NOT EXISTS study_place    VARCHAR(10),
  ADD COLUMN IF NOT EXISTS joined_on      DATE DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS notes          TEXT,
  ADD COLUMN IF NOT EXISTS notifications_seen_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at    TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE user_student ALTER COLUMN password TYPE TEXT;   -- room for bcrypt hashes
ALTER TABLE user_student ALTER COLUMN std_id SET DEFAULT ('UNIC' || to_char(now(), 'YY') || lpad(nextval('std_id_seq')::text, 4, '0'));

-- integrity rules. They are created defensively: if your OLD data has duplicates/odd roles the script
-- prints a NOTICE and carries on, so you can clean the data and re-run.
DO $$ BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS uq_user_student_email ON user_student (lower(email_id));
EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'Duplicate emails exist — fix them, then re-run to enforce unique emails';
END $$;
DO $$ BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS uq_user_student_std_id ON user_student (std_id) WHERE std_id IS NOT NULL;
EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'Duplicate student IDs exist — fix them, then re-run to enforce unique IDs';
END $$;
-- roles: student | faculty | admin | fsadmin (finance & accounts) | staff (front office — enquiries only). Recreated on every run so older databases pick up new roles.
ALTER TABLE user_student DROP CONSTRAINT IF EXISTS user_student_study_check;
ALTER TABLE user_student ADD CONSTRAINT user_student_study_check CHECK ((study_mode IS NULL OR study_mode IN ('online','hybrid','offline')) AND (study_place IS NULL OR study_place IN ('centre','home')));
ALTER TABLE user_student DROP CONSTRAINT IF EXISTS user_student_role_check;
ALTER TABLE user_student ADD CONSTRAINT user_student_role_check CHECK (user_role IN ('student','faculty','admin','fsadmin','staff')) NOT VALID;
CREATE INDEX IF NOT EXISTS idx_user_student_programme ON user_student(programme_id);
CREATE INDEX IF NOT EXISTS idx_user_student_role      ON user_student(user_role);
CREATE INDEX IF NOT EXISTS idx_user_student_batch     ON user_student(batch_id);

-- Keep programme and batch consistent no matter who changes them (admin screen, import, SQL):
--  • choosing a batch moves the student to that batch's programme
--  • changing only the programme drops a batch that belongs to a different programme
CREATE OR REPLACE FUNCTION sync_student_programme() RETURNS trigger AS $f$
BEGIN
  IF NEW.batch_id IS NOT NULL THEN
    IF TG_OP = 'INSERT' OR NEW.batch_id IS DISTINCT FROM OLD.batch_id THEN
      SELECT programme_id INTO NEW.programme_id FROM batches WHERE batch_id = NEW.batch_id;
    ELSIF NEW.programme_id IS DISTINCT FROM OLD.programme_id THEN
      IF NOT EXISTS (SELECT 1 FROM batches WHERE batch_id = NEW.batch_id AND programme_id = NEW.programme_id) THEN NEW.batch_id := NULL; END IF;
    END IF;
  END IF;
  RETURN NEW;
END $f$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_user_student_sync ON user_student;
CREATE TRIGGER trg_user_student_sync BEFORE INSERT OR UPDATE ON user_student FOR EACH ROW EXECUTE FUNCTION sync_student_programme();

-- 1b2. ROLE MAPPING — one person can hold several roles (e.g. faculty + admin) and switch between them after login.
-- user_student.user_role is the DEFAULT role used at login; user_roles lists every role the person may switch to.
CREATE TABLE IF NOT EXISTS user_roles (
  user_id    INTEGER NOT NULL REFERENCES user_student(user_id) ON DELETE CASCADE,
  role       VARCHAR(20) NOT NULL CHECK (role IN ('student','faculty','admin','fsadmin','staff')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT user_roles_pkey PRIMARY KEY (user_id, role)
);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON user_roles(role);
-- the default role is always one of the mapped roles, whoever changes it
CREATE OR REPLACE FUNCTION sync_primary_role() RETURNS trigger AS $f$
BEGIN
  IF NEW.user_role IN ('student','faculty','admin','fsadmin','staff') THEN
    INSERT INTO user_roles(user_id, role) VALUES (NEW.user_id, NEW.user_role) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $f$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_user_student_primary_role ON user_student;
CREATE TRIGGER trg_user_student_primary_role AFTER INSERT OR UPDATE OF user_role ON user_student FOR EACH ROW EXECUTE FUNCTION sync_primary_role();
INSERT INTO user_roles (user_id, role) SELECT user_id, user_role FROM user_student WHERE user_role IN ('student','faculty','admin','fsadmin','staff') ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $f$ BEGIN NEW.updated_at = now(); RETURN NEW; END $f$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_user_student_updated ON user_student;
CREATE TRIGGER trg_user_student_updated BEFORE UPDATE ON user_student FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 1c. LOGIN ACTIVITY — every sign-in attempt; also drives the "5 wrong passwords = 15 min lock" rule
CREATE TABLE IF NOT EXISTS login_attempts (
  id          BIGSERIAL PRIMARY KEY,
  identifier  VARCHAR(200) NOT NULL,          -- what was typed (email / student ID), lower-cased
  user_id     INTEGER,
  success     BOOLEAN NOT NULL,
  reason      VARCHAR(30),                    -- ok | bad_password | unknown_user | inactive | locked
  ip          VARCHAR(60),
  user_agent  VARCHAR(250),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_login_attempts_lookup ON login_attempts(identifier, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_login_attempts_user   ON login_attempts(user_id, created_at DESC);

-- 1c2. ENQUIRIES — admission enquiries from the website (or phone / walk-in). Admin follows up, then registers the person as a student.
CREATE TABLE IF NOT EXISTS enquiries (
  enquiry_id       SERIAL PRIMARY KEY,
  name             VARCHAR(150) NOT NULL,
  mobile           VARCHAR(20)  NOT NULL,
  email            VARCHAR(200),
  class_name       VARCHAR(100),                  -- class / course they are interested in
  school_name      VARCHAR(200),
  study_mode       VARCHAR(10),                   -- online | hybrid | offline
  study_place      VARCHAR(10),                   -- centre | home  (offline / hybrid)
  home_address     TEXT,                          -- asked when they choose to study at home
  message          TEXT,
  source           VARCHAR(20)  NOT NULL DEFAULT 'website',   -- website | phone | walk-in | referral | other
  status           VARCHAR(12)  NOT NULL DEFAULT 'new',       -- new | contacted | follow_up | enrolled | closed
  notes            TEXT,                          -- staff notes (call outcomes etc.)
  follow_up_on     DATE,
  enrolled_user_id INTEGER REFERENCES user_student(user_id) ON DELETE SET NULL,   -- the student account created from this enquiry
  ip               VARCHAR(60),                   -- website submissions only, used to stop spam
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT enquiries_status_check CHECK (status IN ('new','contacted','follow_up','enrolled','closed'))
);
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS study_mode VARCHAR(10), ADD COLUMN IF NOT EXISTS study_place VARCHAR(10), ADD COLUMN IF NOT EXISTS home_address TEXT;
ALTER TABLE enquiries DROP CONSTRAINT IF EXISTS enquiries_study_check;
ALTER TABLE enquiries ADD CONSTRAINT enquiries_study_check CHECK ((study_mode IS NULL OR study_mode IN ('online','hybrid','offline')) AND (study_place IS NULL OR study_place IN ('centre','home')));
-- 1c3. PREFERRED TIME SLOT — asked on the enquiry form and carried over to the student at registration.
--      pref_days = days of the week the student can attend (JSON array, 1 = Monday … 7 = Sunday)
--      pref_slot = morning | afternoon | evening | custom     pref_from / pref_to = the daily time window
ALTER TABLE enquiries    ADD COLUMN IF NOT EXISTS pref_days JSONB, ADD COLUMN IF NOT EXISTS pref_slot VARCHAR(10), ADD COLUMN IF NOT EXISTS pref_from TIME, ADD COLUMN IF NOT EXISTS pref_to TIME;
ALTER TABLE user_student ADD COLUMN IF NOT EXISTS pref_days JSONB, ADD COLUMN IF NOT EXISTS pref_slot VARCHAR(10), ADD COLUMN IF NOT EXISTS pref_from TIME, ADD COLUMN IF NOT EXISTS pref_to TIME;
ALTER TABLE enquiries    DROP CONSTRAINT IF EXISTS enquiries_slot_check;
ALTER TABLE enquiries    ADD CONSTRAINT enquiries_slot_check    CHECK (pref_slot IS NULL OR pref_slot IN ('morning','afternoon','evening','custom'));
ALTER TABLE user_student DROP CONSTRAINT IF EXISTS user_student_slot_check;
ALTER TABLE user_student ADD CONSTRAINT user_student_slot_check CHECK (pref_slot IS NULL OR pref_slot IN ('morning','afternoon','evening','custom'));
-- 1c4. PHOTO + PARENT / WHATSAPP NUMBERS (enquiry → registration)
--      photo     = compressed JPEG (max 200 KB) stored as a data URL; list screens never select it, they load /api/photo/... instead
--      photo_at  = when it was last changed (also tells the screens that a photo exists)
--      parent_mobile (enquiries) / guardian_mobile (students) = parent's number;  whatsapp_no = number used for WhatsApp messages
ALTER TABLE enquiries    ADD COLUMN IF NOT EXISTS photo TEXT, ADD COLUMN IF NOT EXISTS photo_at TIMESTAMPTZ, ADD COLUMN IF NOT EXISTS parent_mobile VARCHAR(20), ADD COLUMN IF NOT EXISTS whatsapp_no VARCHAR(20);
ALTER TABLE user_student ADD COLUMN IF NOT EXISTS photo TEXT, ADD COLUMN IF NOT EXISTS photo_at TIMESTAMPTZ, ADD COLUMN IF NOT EXISTS whatsapp_no VARCHAR(20);
ALTER TABLE enquiries    DROP CONSTRAINT IF EXISTS enquiries_photo_check;
ALTER TABLE enquiries    ADD CONSTRAINT enquiries_photo_check    CHECK (photo IS NULL OR length(photo) <= 300000);
ALTER TABLE user_student DROP CONSTRAINT IF EXISTS user_student_photo_check;
ALTER TABLE user_student ADD CONSTRAINT user_student_photo_check CHECK (photo IS NULL OR length(photo) <= 300000);
CREATE INDEX IF NOT EXISTS idx_enquiries_status  ON enquiries(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_enquiries_mobile  ON enquiries(mobile);
CREATE INDEX IF NOT EXISTS idx_enquiries_ip      ON enquiries(ip, created_at DESC);
DROP TRIGGER IF EXISTS trg_enquiries_updated ON enquiries;
CREATE TRIGGER trg_enquiries_updated BEFORE UPDATE ON enquiries FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 1d. AUDIT LOG — who changed what (users, exams, keys, results, structure)
CREATE TABLE IF NOT EXISTS audit_log (
  id          BIGSERIAL PRIMARY KEY,
  user_id     INTEGER,
  user_name   VARCHAR(150),
  action      VARCHAR(60)  NOT NULL,          -- e.g. user.create, exam.key_upload, results.publish
  entity      VARCHAR(40),
  entity_id   VARCHAR(80),
  details     JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_log_created ON audit_log(created_at DESC);

-- 2. EXAMS — replaces exam_config.json (test schedule)
CREATE TABLE IF NOT EXISTS exams (
  exam_module     VARCHAR(80) PRIMARY KEY,
  exam_name       VARCHAR(250) NOT NULL,
  programme_id    INTEGER REFERENCES programmes(programme_id) ON DELETE SET NULL,  -- NULL = open to every programme
  batch_id        INTEGER REFERENCES batches(batch_id) ON DELETE SET NULL,         -- NULL = every batch of that programme
  active          BOOLEAN NOT NULL DEFAULT false,
  duration_sec    INTEGER NOT NULL DEFAULT 5400,
  total_questions INTEGER NOT NULL DEFAULT 0,
  start_time      TIMESTAMPTZ,
  password        VARCHAR(100),
  instructions    JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE exams ADD COLUMN IF NOT EXISTS batch_id INTEGER REFERENCES batches(batch_id) ON DELETE SET NULL;
-- anti-malpractice: each student sees the questions of every section in a different order (answers are still stored against the original numbers)
ALTER TABLE exams ADD COLUMN IF NOT EXISTS shuffle_questions BOOLEAN NOT NULL DEFAULT true;

-- 2b. QUESTION PAPERS — created in the admin portal (PDF crop or image upload); replaces data/papers + data/images files
CREATE TABLE IF NOT EXISTS exam_images (
  image_id    SERIAL PRIMARY KEY,
  exam_module VARCHAR(80) NOT NULL REFERENCES exams(exam_module) ON DELETE CASCADE,
  mime        VARCHAR(40) NOT NULL DEFAULT 'image/jpeg',
  data        TEXT NOT NULL,                      -- base64
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS exam_questions (
  exam_module VARCHAR(80) NOT NULL REFERENCES exams(exam_module) ON DELETE CASCADE,
  q_no        INTEGER NOT NULL,
  type        VARCHAR(10) NOT NULL DEFAULT 'MCQ',  -- MCQ | MSQ | NAT
  section     VARCHAR(80) NOT NULL DEFAULT 'General',
  options     JSONB NOT NULL DEFAULT '["1","2","3","4"]'::jsonb,
  image_id    INTEGER REFERENCES exam_images(image_id) ON DELETE SET NULL,
  CONSTRAINT exam_questions_pkey PRIMARY KEY (exam_module, q_no)
);

-- 2c. RAW SUBMISSIONS — one row per student per exam, exactly what the student answered
CREATE TABLE IF NOT EXISTS uniqdata (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(200),
  email       VARCHAR(200),
  s_id        VARCHAR(100) NOT NULL,          -- student ID (std_id)
  exam_module VARCHAR(80)  NOT NULL,
  responses   TEXT,                           -- JSON string: {"q1":"2","q2":"N","q3":"NV",…}  (N = seen, NV = not visited)
  correct     TEXT,                           -- JSON string: seconds spent per question
  marks       TEXT,                           -- legacy: end-time + start-time ISO strings
  timedate    TIMESTAMPTZ NOT NULL DEFAULT now(),
  integrity   JSONB                           -- {"tabSwitches":2,"hiddenSec":35}: how often / how long the student left the exam window
);
ALTER TABLE uniqdata ADD COLUMN IF NOT EXISTS integrity JSONB;

-- 3. ANSWER KEYS — replaces answerKeys.json; uploaded by admin after the exam
CREATE TABLE IF NOT EXISTS answer_keys (
  exam_module     VARCHAR(80) PRIMARY KEY REFERENCES exams(exam_module) ON DELETE CASCADE,
  answers         JSONB NOT NULL,                                   -- ["B","3","2 OR 4", ...] in question order
  marking         JSONB,                                            -- {"correct":4,"wrong":-1,"unattempted":0}; NULL = custom scheme, marks not computed
  published       BOOLEAN NOT NULL DEFAULT false,                   -- students see results only when true AND the exam is closed
  release_at      TIMESTAMPTZ,                                      -- optional: results appear for EVERY student at this same moment
  uploaded_by     VARCHAR(150),
  uploaded_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at    TIMESTAMPTZ,
  processed_count INTEGER
);

ALTER TABLE answer_keys ADD COLUMN IF NOT EXISTS release_at TIMESTAMPTZ;

-- 4. EXAM RESULTS — written automatically when a key is uploaded; students/analytics read ONLY this table
CREATE TABLE IF NOT EXISTS exam_results (
  id             SERIAL PRIMARY KEY,
  exam_module    VARCHAR(80) NOT NULL REFERENCES exams(exam_module) ON DELETE CASCADE,
  s_id           VARCHAR(100) NOT NULL,
  user_id        INTEGER,
  name           VARCHAR(200),
  programme_id   INTEGER,
  correct        INTEGER NOT NULL DEFAULT 0,
  wrong          INTEGER NOT NULL DEFAULT 0,
  skipped        INTEGER NOT NULL DEFAULT 0,
  marks          NUMERIC(8,2),
  max_marks      NUMERIC(8,2),
  rank           INTEGER,
  section_stats  JSONB NOT NULL DEFAULT '{}'::jsonb,
  detail         JSONB NOT NULL DEFAULT '[]'::jsonb,                -- [{n,section,given,key,status}]
  time_spent_sec INTEGER,
  tab_switches   INTEGER NOT NULL DEFAULT 0,                        -- times the student left the exam window (staff only)
  hidden_sec     INTEGER NOT NULL DEFAULT 0,                        -- total seconds away
  submitted_at   TIMESTAMPTZ,
  processed_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT exam_results_module_sid_key UNIQUE (exam_module, s_id)
);
ALTER TABLE exam_results ADD COLUMN IF NOT EXISTS tab_switches INTEGER NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS hidden_sec INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_exam_results_sid ON exam_results(s_id);

-- 4b. QUESTION STATISTICS — how the whole class did on each question (difficulty, average time). Written by the same processing step.
CREATE TABLE IF NOT EXISTS exam_question_stats (
  exam_module VARCHAR(80) NOT NULL REFERENCES exams(exam_module) ON DELETE CASCADE,
  q_no        INTEGER NOT NULL,
  section     VARCHAR(80),
  attempted   INTEGER NOT NULL DEFAULT 0,     -- answered (right + wrong)
  correct     INTEGER NOT NULL DEFAULT 0,
  wrong       INTEGER NOT NULL DEFAULT 0,
  skipped     INTEGER NOT NULL DEFAULT 0,     -- opened but left unanswered
  unseen      INTEGER NOT NULL DEFAULT 0,     -- never opened
  avg_sec     INTEGER,                        -- average seconds spent by the class
  CONSTRAINT exam_question_stats_pkey PRIMARY KEY (exam_module, q_no)
);
CREATE INDEX IF NOT EXISTS idx_uniqdata_sid_module ON uniqdata(s_id, exam_module);

-- 5. CLASSES / ATTENDANCE (adds programme link; keeps old columns)
CREATE TABLE IF NOT EXISTS classes (
  id SERIAL PRIMARY KEY,
  session VARCHAR(50) NOT NULL,
  subject VARCHAR(150) NOT NULL,
  topic VARCHAR(300),
  faculty_name VARCHAR(150) NOT NULL,
  student_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE classes
  ADD COLUMN IF NOT EXISTS school_id VARCHAR(100),
  ADD COLUMN IF NOT EXISTS faculty_user_id INTEGER,
  ADD COLUMN IF NOT EXISTS programme_id INTEGER REFERENCES programmes(programme_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS batch_id INTEGER REFERENCES batches(batch_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS subject_id INTEGER REFERENCES subjects(subject_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS class_date DATE,
  ADD COLUMN IF NOT EXISTS start_time TIME,
  ADD COLUMN IF NOT EXISTS end_time TIME,
  ADD COLUMN IF NOT EXISTS syllabus_link TEXT,
  ADD COLUMN IF NOT EXISTS notes_link TEXT,
  ADD COLUMN IF NOT EXISTS video_link TEXT,
  ADD COLUMN IF NOT EXISTS assignment_link TEXT,
  ADD COLUMN IF NOT EXISTS class_status TEXT,
  ADD COLUMN IF NOT EXISTS reason_remarks TEXT,
  ADD COLUMN IF NOT EXISTS who_updated TEXT;
CREATE INDEX IF NOT EXISTS idx_classes_date ON classes(class_date);
CREATE INDEX IF NOT EXISTS idx_classes_programme ON classes(programme_id);
CREATE INDEX IF NOT EXISTS idx_classes_batch ON classes(batch_id);
CREATE INDEX IF NOT EXISTS idx_classes_faculty ON classes(faculty_user_id);
DO $$ BEGIN   -- one class per batch / date / start time (stops timetable generation from duplicating)
  CREATE UNIQUE INDEX IF NOT EXISTS uq_classes_batch_slot ON classes (batch_id, class_date, start_time) WHERE batch_id IS NOT NULL AND class_date IS NOT NULL AND start_time IS NOT NULL;
EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'Duplicate classes exist for the same batch/date/time — fix them, then re-run';
END $$;

CREATE TABLE IF NOT EXISTS attendance (
  id SERIAL PRIMARY KEY,
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  attendance_data JSONB NOT NULL DEFAULT '[]'::jsonb,
  marked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS who_updated TEXT;
CREATE INDEX IF NOT EXISTS idx_attendance_class ON attendance(class_id);
CREATE INDEX IF NOT EXISTS idx_attendance_data_gin ON attendance USING GIN (attendance_data);
-- (the table above is the OLD attendance format — one JSON blob per class. It is kept only so old data can be copied; the app now uses attendance_records.)

-- 5b. ATTENDANCE RECORDS — one row per student per class (fast reports, real foreign keys)
CREATE TABLE IF NOT EXISTS attendance_records (
  id                   BIGSERIAL PRIMARY KEY,
  class_id             INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  user_id              INTEGER NOT NULL REFERENCES user_student(user_id) ON DELETE CASCADE,
  status               VARCHAR(10) NOT NULL CHECK (status IN ('Present','Absent','Late','Reason')),
  reason               TEXT,
  assignment_submitted BOOLEAN NOT NULL DEFAULT false,
  assignment_link      TEXT,
  marked_by            VARCHAR(150),
  marked_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT attendance_records_class_user_key UNIQUE (class_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_attendance_records_user ON attendance_records(user_id, marked_at DESC);

-- copy old JSON attendance into the new table (safe to re-run: existing rows are left alone)
INSERT INTO attendance_records (class_id, user_id, status, reason, assignment_submitted, assignment_link, marked_by, marked_at)
SELECT DISTINCT ON (a.class_id, u.user_id)
       a.class_id, u.user_id, e->>'status', NULLIF(e->>'reason',''),
       COALESCE((e->>'assignment_submitted')::boolean, false), NULLIF(e->>'assignment_submission_link',''), a.who_updated, a.marked_at
FROM attendance a
CROSS JOIN LATERAL jsonb_array_elements(a.attendance_data) e
JOIN user_student u ON u.std_id = e->>'student_id'
WHERE e->>'status' IN ('Present','Absent','Late','Reason')
ORDER BY a.class_id, u.user_id, a.marked_at DESC
ON CONFLICT (class_id, user_id) DO NOTHING;

-- 5c. WEEKLY TIMETABLE — recurring slots per batch; "Generate classes" turns them into dated classes
CREATE TABLE IF NOT EXISTS timetable_slots (
  slot_id         SERIAL PRIMARY KEY,
  batch_id        INTEGER NOT NULL REFERENCES batches(batch_id) ON DELETE CASCADE,
  weekday         SMALLINT NOT NULL CHECK (weekday BETWEEN 1 AND 7),     -- 1 = Monday … 7 = Sunday
  start_time      TIME NOT NULL,
  end_time        TIME NOT NULL,
  subject_id      INTEGER REFERENCES subjects(subject_id) ON DELETE SET NULL,
  subject_name    VARCHAR(150) NOT NULL,
  faculty_user_id INTEGER REFERENCES user_student(user_id) ON DELETE SET NULL,
  faculty_name    VARCHAR(150),
  room            VARCHAR(60),
  active          BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT timetable_slots_time_check CHECK (end_time > start_time)
);
CREATE INDEX IF NOT EXISTS idx_timetable_batch ON timetable_slots(batch_id, weekday);

-- 5d. ANNOUNCEMENTS — notice board (shown on the student home)
CREATE TABLE IF NOT EXISTS announcements (
  id              SERIAL PRIMARY KEY,
  title           VARCHAR(200) NOT NULL,
  body            TEXT NOT NULL,
  programme_id    INTEGER REFERENCES programmes(programme_id) ON DELETE CASCADE,   -- both NULL = everyone
  batch_id        INTEGER REFERENCES batches(batch_id) ON DELETE CASCADE,
  pinned          BOOLEAN NOT NULL DEFAULT false,
  publish_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at      TIMESTAMPTZ,
  created_by      VARCHAR(150),
  created_by_id   INTEGER,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_announcements_publish ON announcements(publish_at DESC);

CREATE TABLE IF NOT EXISTS class_feedback (
  id SERIAL PRIMARY KEY,
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  std_id VARCHAR(100) NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  feedback_text TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT class_feedback_class_std_key UNIQUE (class_id, std_id)
);

-- 6. TASKS (assignments) — now targeted by programme
CREATE TABLE IF NOT EXISTS tasks (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS task_type TEXT DEFAULT 'Assignment',
  ADD COLUMN IF NOT EXISTS subject TEXT,
  ADD COLUMN IF NOT EXISTS total_marks INTEGER,
  ADD COLUMN IF NOT EXISTS due_date DATE,
  ADD COLUMN IF NOT EXISTS due_time TIME,
  ADD COLUMN IF NOT EXISTS attachment_link TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS target_mode TEXT,
  ADD COLUMN IF NOT EXISTS target_class_name TEXT,
  ADD COLUMN IF NOT EXISTS target_school_id JSONB,
  ADD COLUMN IF NOT EXISTS programme_id INTEGER REFERENCES programmes(programme_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS batch_id INTEGER REFERENCES batches(batch_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_by_id INTEGER,                    -- the faculty/admin who set it (faculty see their own)
  ADD COLUMN IF NOT EXISTS who_create_at TEXT;

CREATE INDEX IF NOT EXISTS idx_tasks_creator ON tasks(created_by_id);

CREATE TABLE IF NOT EXISTS task_submissions (
  id SERIAL PRIMARY KEY,
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  std_id VARCHAR(100) NOT NULL,
  submission_link TEXT,
  submission_text TEXT,
  submitted_at TIMESTAMPTZ,
  marks_obtained NUMERIC(8,2),
  feedback TEXT,
  graded_at TIMESTAMPTZ
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'task_submissions_task_id_std_id_key') THEN
    ALTER TABLE task_submissions ADD CONSTRAINT task_submissions_task_id_std_id_key UNIQUE (task_id, std_id);
  END IF;
END $$;

-- ============================================================
-- 7. FEES (accounting) — readable ONLY through the fsadmin role. Money records are never deleted:
--    a wrong payment is CANCELLED with a reason (the receipt number stays on file), so the books always add up.
-- ============================================================
CREATE SEQUENCE IF NOT EXISTS fee_receipt_seq START 1;

-- a fee plan = a named list of instalments, e.g. "JEE 2026-27 · Full fee"
CREATE TABLE IF NOT EXISTS fee_plans (
  plan_id      SERIAL PRIMARY KEY,
  name         VARCHAR(150) NOT NULL,
  programme_id INTEGER REFERENCES programmes(programme_id) ON DELETE SET NULL,
  batch_id     INTEGER REFERENCES batches(batch_id) ON DELETE SET NULL,
  year_id      INTEGER REFERENCES academic_years(year_id) ON DELETE SET NULL,
  installments JSONB NOT NULL DEFAULT '[]'::jsonb,         -- [{"label":"Term 1","amount":15000,"due_date":"2026-06-15"}, …]
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  description  TEXT,
  active       BOOLEAN NOT NULL DEFAULT true,
  created_by   VARCHAR(150),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- what a student owes: one row per instalment / extra charge / discount
CREATE TABLE IF NOT EXISTS fee_dues (
  due_id     SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES user_student(user_id) ON DELETE CASCADE,
  plan_id    INTEGER REFERENCES fee_plans(plan_id) ON DELETE SET NULL,
  label      VARCHAR(150) NOT NULL,
  amount     NUMERIC(12,2) NOT NULL CHECK (amount <> 0),   -- positive = charge · negative = discount / scholarship / waiver
  due_date   DATE,
  note       TEXT,
  created_by VARCHAR(150),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_fee_dues_user ON fee_dues(user_id, due_date);
CREATE UNIQUE INDEX IF NOT EXISTS uq_fee_dues_plan_label ON fee_dues(user_id, plan_id, label) WHERE plan_id IS NOT NULL;   -- a plan can't be assigned twice

-- what a student paid (or was refunded)
CREATE TABLE IF NOT EXISTS fee_payments (
  payment_id        SERIAL PRIMARY KEY,
  receipt_no        VARCHAR(20) NOT NULL UNIQUE DEFAULT ('R' || to_char(now(), 'YY') || lpad(nextval('fee_receipt_seq')::text, 6, '0')),
  user_id           INTEGER NOT NULL REFERENCES user_student(user_id) ON DELETE RESTRICT,   -- a person with money records can't be deleted, only deactivated
  kind              VARCHAR(8)  NOT NULL DEFAULT 'payment' CHECK (kind IN ('payment','refund')),
  amount            NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  paid_on           DATE NOT NULL DEFAULT CURRENT_DATE,
  mode              VARCHAR(10) NOT NULL CHECK (mode IN ('cash','upi','card','bank','cheque','online')),
  reference         VARCHAR(100),                       -- UPI / transaction / cheque number
  note              TEXT,
  collected_by_id   INTEGER,
  collected_by_name VARCHAR(150),
  status            VARCHAR(10) NOT NULL DEFAULT 'received' CHECK (status IN ('received','cancelled')),
  cancelled_reason  TEXT,
  cancelled_at      TIMESTAMPTZ,
  cancelled_by      VARCHAR(150),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_fee_payments_user ON fee_payments(user_id, paid_on DESC);
CREATE INDEX IF NOT EXISTS idx_fee_payments_date ON fee_payments(paid_on);

CREATE OR REPLACE FUNCTION fee_payments_guard() RETURNS trigger AS $f$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Fee payments cannot be deleted — cancel the payment instead'; END IF;
  IF NEW.user_id <> OLD.user_id OR NEW.amount <> OLD.amount OR NEW.kind <> OLD.kind OR NEW.paid_on <> OLD.paid_on
     OR NEW.mode <> OLD.mode OR NEW.receipt_no <> OLD.receipt_no THEN
    RAISE EXCEPTION 'A recorded payment cannot be edited — cancel it and enter a new one';
  END IF;
  IF OLD.status = 'cancelled' AND NEW.status <> 'cancelled' THEN RAISE EXCEPTION 'A cancelled payment cannot be restored'; END IF;
  RETURN NEW;
END $f$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_fee_payments_guard ON fee_payments;
CREATE TRIGGER trg_fee_payments_guard BEFORE UPDATE OR DELETE ON fee_payments FOR EACH ROW EXECUTE FUNCTION fee_payments_guard();
