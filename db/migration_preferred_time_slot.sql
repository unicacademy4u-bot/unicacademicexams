-- Preferred time slot (Week days + daily time). Safe to run more than once.
-- 1c3. PREFERRED TIME SLOT — asked on the enquiry form and carried over to the student at registration.
--      pref_days = days of the week the student can attend (JSON array, 1 = Monday … 7 = Sunday)
--      pref_slot = morning | afternoon | evening | custom     pref_from / pref_to = the daily time window
ALTER TABLE enquiries    ADD COLUMN IF NOT EXISTS pref_days JSONB, ADD COLUMN IF NOT EXISTS pref_slot VARCHAR(10), ADD COLUMN IF NOT EXISTS pref_from TIME, ADD COLUMN IF NOT EXISTS pref_to TIME;
ALTER TABLE user_student ADD COLUMN IF NOT EXISTS pref_days JSONB, ADD COLUMN IF NOT EXISTS pref_slot VARCHAR(10), ADD COLUMN IF NOT EXISTS pref_from TIME, ADD COLUMN IF NOT EXISTS pref_to TIME;
ALTER TABLE enquiries    DROP CONSTRAINT IF EXISTS enquiries_slot_check;
ALTER TABLE enquiries    ADD CONSTRAINT enquiries_slot_check    CHECK (pref_slot IS NULL OR pref_slot IN ('morning','afternoon','evening','custom'));
ALTER TABLE user_student DROP CONSTRAINT IF EXISTS user_student_slot_check;
ALTER TABLE user_student ADD CONSTRAINT user_student_slot_check CHECK (pref_slot IS NULL OR pref_slot IN ('morning','afternoon','evening','custom'));
