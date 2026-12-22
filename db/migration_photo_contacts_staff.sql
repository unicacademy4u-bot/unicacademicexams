-- Photo (max 200 KB), parent + WhatsApp numbers, and the new 'staff' role (front office: enquiries only).
-- Safe to run more than once. Run it BEFORE deploying the new code, then reload Hasura metadata.

-- 1) the new role
ALTER TABLE user_student DROP CONSTRAINT IF EXISTS user_student_role_check;
ALTER TABLE user_student ADD CONSTRAINT user_student_role_check CHECK (user_role IN ('student','faculty','admin','fsadmin','staff')) NOT VALID;
ALTER TABLE user_roles   DROP CONSTRAINT IF EXISTS user_roles_role_check;
ALTER TABLE user_roles   ADD CONSTRAINT user_roles_role_check CHECK (role IN ('student','faculty','admin','fsadmin','staff'));
CREATE OR REPLACE FUNCTION sync_primary_role() RETURNS trigger AS $f$
BEGIN
  IF NEW.user_role IN ('student','faculty','admin','fsadmin','staff') THEN
    INSERT INTO user_roles(user_id, role) VALUES (NEW.user_id, NEW.user_role) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $f$ LANGUAGE plpgsql;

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
