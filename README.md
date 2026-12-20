# UNIC Academy — Exam & Academy Portal (Next.js)

Students: login/register → exams → results → tasks → attendance.
Admin / faculty: users, **programmes**, test schedule, **answer-key upload with automatic result processing**, analytics, classes, attendance, reports, tasks.

Next.js 14 (App Router) · TypeScript · Tailwind · Hasura/Postgres (same database you already use).

---
## Deploy (first time, ~10 minutes)

1. **Env vars** — copy `.env.example` → `.env.local`:
   `HASURA_URL`, `HASURA_SECRET`, `SESSION_SECRET` (`openssl rand -base64 32`), and for a **new database** also
   `ADMIN_EMAIL` + `ADMIN_PASSWORD` (8+ chars) — `npm run setup` creates the first admin from them.
2. **Create the tables + migrate your old data (one command):**
   ```bash
   npm install
   npm run setup
   ```
   This runs `db/schema.sql`, tracks the tables in Hasura, creates the programmes (JEE, NEET, School, College),
   **links every existing student to a programme from their class name**, and copies `exams.json` + `answer-keys.json` into the database.
   It is safe to run again. (Needs the Hasura admin secret; it uses Hasura's `run_sql` API.)
3. Setup creates the first admin (if none exists). Log in with it, change the password, then delete `ADMIN_PASSWORD` from `.env.local`.
4. `npm run setup` also creates the current academic year, subjects, one default batch per programme, and moves existing students into their programme's batch (change later with *Users → select → Move to…*).
5. **Deploy to Vercel**: import the repo, add the same 3 env vars, deploy.
6. Log in as admin → **Exams & results → “Process all results”** once. This fills the new `exam_results` table from the old submissions.
7. After that you can delete `data/exams.json` and `data/answer-keys.json` — nothing reads them any more.

> Rotate `HASURA_SECRET` and the exam passwords first — they were in a public repo.

## The new exam workflow

1. **Programmes** — Admin → Programmes. A student belongs to one programme (set in Users, or in bulk). Registration assigns it automatically from the class chosen.
2. **Schedule** — Exams & results → *New exam*: name, date/time, duration, password, and the programme it is for (blank = everyone). Students only see exams for their programme.
3. Students take the exam. Raw answers go to `uniqdata` exactly as before.
4. **After the exam** — open the exam → paste/upload the key → **Save key & process results**.
   The key is validated against the paper (count, valid options), then **every submission is scored and written to `exam_results`**
   (marks, rank, section stats, per-question detail). Students, analytics and CSV export read only that table.
   Late submissions are scored automatically if the key already exists. Change the key any time → results are re-calculated.
5. **Publish** — tick *Publish results to students* (and *Close the exam*). Hidden until both are true, so the key can't leak while others are still writing.

Key formats: one answer per line · `1,B` lines · comma-separated · JSON array · CSV. Special answers: `3 OR -2`, `A;C` (multi-correct), `2.5 to 3` (range).
Marking scheme (+4 / −1 by default) is set per exam; tick *Custom scheme* if an exam has bonus rules — you then get right/wrong counts and rank by correct answers.

## User management & login
- **`user_student`** is the login table for everyone (student / faculty / admin). `db/schema.sql` now **creates it** on a new database and upgrades an old one.
- **Student ID** is generated automatically (`UNIC` + year + counter, e.g. `UNIC261001`) when left blank — at registration, when an admin adds a user, and on import.
- **Passwords are hashed (bcrypt).** Existing plain-text passwords are upgraded to hashes automatically the first time that user logs in. Admins never see passwords; leaving the password blank on edit keeps the current one.
- **Unique email (case-insensitive) and unique student ID** are enforced by the database; emails are stored lower-case.
- **Login protection:** 5 wrong passwords for the same ID lock it for 15 minutes; every attempt is recorded in `login_attempts` and shown in **Admin → Login activity**. Each user also gets a *last login* time.
- **Bulk import** (Admin → Users → Import CSV): paste or upload a spreadsheet; duplicates and bad rows are skipped with the reason; blank passwords are generated and offered once as a downloadable credentials CSV. **Export CSV** gives the current user list (no passwords).
- Safety rails: an admin can't delete, deactivate or demote their own account; roles are limited to student / faculty / admin.

## Fair exams (reducing malpractice)
- **Different order for every student.** Questions inside each section are shuffled per student (sections stay in order, like the real exam). The order is fixed for that student — a reload or resume shows the same order — and everything is saved against the **original question numbers**, so scoring, the key and analytics are untouched. Switch it off per exam with *Shuffle question order for each student* in the exam form (on by default).
- **Same numbering for everyone in the result.** The result review always uses the original paper numbering, so students and teachers talk about the same “Q12”; each question notes “you saw it as #7” if the student's screen was different.
- **Everyone gets results at the same moment.** When publishing, set **Release at** (optional) — results appear for all students at exactly that time, never earlier for some. Until then a student sees “Results for every student will be released on …”. Late submissions can't leak anything earlier because release is controlled by the key, not by processing.
- **Leaving the exam window is recorded.** The number of times and total seconds away are stored and shown to staff in the rank list (**Left window** column, red when 3+ times or 60+ seconds; included in the CSV). The student sees a notice, which is itself a deterrent. Copy, paste, cut, right-click and text selection are disabled on the exam screen.
- **Honest limits:** a web page cannot stop someone photographing the screen with a phone, using a second device, or being told answers by someone nearby; shuffling and logging make copying harder and visible but are not a substitute for a supervised room. Browser-based blocking can also be bypassed by a determined student, which is why the **record** (not just the block) matters.

## Previewing the full question paper (staff)
**Exams & results → Preview** (also reachable from the paper editor and the key page) opens the whole paper on one page, section by section: every question image in order, its type and options, a **Show answer key** switch that marks the right option on each question, section jump links, and **Print / Save PDF** (navigation is hidden when printing). It warns about questions whose image is missing and about an answer key whose length no longer matches the paper. Use it to proof-read a paper before opening the exam and to check a key before publishing results.

## Pages
- **`/` — public information page** (about, vision & mission, why UNIC, programs, success stories, YouTube channels, founder, contact). All its text is in **`lib/site.ts`** — edit that one file to change the website. Logged-in users see a “Go to my portal” button.
- **`/login`** — log in, or send an **admission enquiry** (`/login?mode=enquiry`). There is **no open self-registration**: student accounts are created by the academy.
- **`/dashboard`** — student portal. **`/results/<exam>`** — question-wise review (below). **`/admin/*`** — staff.

## Result review (question-wise analysis)
After the key is uploaded and published, each student opens **My results → Question-wise review**. It shows: student & exam details · marks, percentage, **grade** (A+ ≥85, A ≥70, B ≥55, C ≥40, D), rank and “better than X% of the class” · attempted / correct / wrong / not answered / **not visited** · positive, negative and final marks · accuracy and attempt rate · time spent (total and per question) · comparison with class average and highest · section-wise table · “look at these first” (easy questions missed), “hard ones you cracked” and “where your time went” · **every question shown with its picture**, your answer and the correct answer laid out against the options (your pick in green ✓ or red ✗, the right option outlined), marks (+/−), your time vs class time, % of the class that got it right and difficulty — or switch to the **Answer table** (Question · Your response · Correct answer · Result · Marks · Time, like the original page) · filters (correct / wrong / not answered / not visited, by section, sorted by time) · **Print / Save as PDF**.
Staff can open the same review for any student from **Exams & results → exam → Rank list → Review** (with a search box).
Class difficulty and average times come from the new `exam_question_stats` table, filled automatically when results are processed. **For results processed before this update, press “Re-process” (or “Process all results”) once** so per-question times and statistics appear.

## Structure (v3)
`Programme → Batch → Student`. A **programme** (JEE, NEET…) has **batches** (e.g. “JEE 2026-27 · Batch A”) inside an **academic year**. Exams, classes, homework, announcements and timetables can be aimed at *everyone*, a *programme* or one *batch*. A database trigger keeps a student's programme and batch consistent: choosing a batch sets the programme; changing only the programme drops a batch that belongs elsewhere.
- **Attendance** is stored one row per student per class (`attendance_records`, unique per class+student) instead of one JSON blob — reports are fast and marking again never duplicates. Old JSON attendance is copied over automatically by the schema script.
- **Timetable**: set a batch's weekly slots once, then **Generate classes** for any range (max 3 months; re-running skips ones that exist).
- **Subjects** and **academic years** are small master lists used by dropdowns.
- **Audit log** records who changed users, exams, keys, results, classes, tasks and timetables.

## Student portal
After login the student lands on **Home**: greeting, a pinned announcement, four quick numbers (attendance %, homework to do, exams coming, last result), **today's classes** (with notes/recording links and Up next / Happening now / Finished), and **What's new for you** — one notification feed merging classes in the next 7 days (cancellations flagged), open and upcoming exams, homework due / overdue / graded with feedback, announcements and newly published results. A 🔔 with an unread count sits in the header; items carry a NEW tag until the student has seen Home. **Profile** shows all details, lets the student update their contact numbers, guardian and address, and **change their password** (name, class, programme and batch stay under academy control).

## Faculty portal
Faculty see only what is theirs: **Home = “my day”** (today's classes with *Mark attendance*, past classes still unmarked, homework with submissions waiting to be graded), **Classes & attendance** (own classes; mark attendance; add links), **Homework & tasks** (create for a batch/programme, view submissions with students who haven't submitted, grade with marks + feedback — only their own tasks), **Announcements** to their batches, and exam analytics. Every API enforces this (a faculty member cannot open another's class or task).

## Admin portal
**Home** shows what needs attention (exams with submissions but no key, results not published, students without a batch, classes today without attendance, ungraded work) plus a *Getting set up* checklist, and a **Find a student** box in the sidebar → **student 360** page (profile, attendance by subject, exam results with review links, homework, recent sign-ins, staff notes). Sidebar groups: People · Teaching · Exams · System.

## Mode of studying, capital names, password eye, and the ⓘ guide
- **Mode of studying** is asked on the **enquiry form** and the **registration form**: *Online · Hybrid · Offline*. **Offline** (and **Hybrid**, which includes in-person classes) asks *“At UNIC centre or at home?”*; choosing **home** asks for the **home address**. The enquiry needs it; the admin registration form is pre-filled from the enquiry and requires it too. It is saved on the student (`study_mode`, `study_place`, and the home address in `address`) and shown on the student's profile and the admin's student page. Users added directly in *Admin → Users* can set it too (optional there).
- **Names are always in CAPITAL letters** — the box converts as you type, and the server converts again before saving (enquiry name, student name, guardian name, bulk import, profile edits), so the data stays consistent even if someone bypasses the form. *Existing* names are not changed automatically; to convert them once, run in the SQL console: `UPDATE user_student SET name = upper(name), guardian_name = upper(guardian_name);`
- **Password boxes have an 👁 eye button** to show / hide what is typed — on login, the student's change-password form, the admin's user form and the registration form.
- **ⓘ “How it works”** — next to the enquiry heading on the login page, on the home page (“How admission works”) and on the admin Enquiries page — opens a guide with the 4 steps (enquiry → we call → we register → you log in) and a **side-by-side preview of the Enquiry form and the Registration form**. The Mode-of-studying buttons in the guide are live, so people can see the centre / home / address questions appear.

## Admission enquiries (instead of open registration)
The public **Enquiry** form (name, mobile, class, message) saves to the `enquiries` table — no account is created. Anti-spam: a hidden field bots fill in, max 5 per hour per network, and one open enquiry per phone number. **Admin → Enquiries** lists them with status counts (New · Contacted · Follow up · Enrolled · Closed), call/email links, notes and a follow-up date (due ones appear on the admin Home). **Register as student** turns an enquiry into a real account in one step: email, class, batch, guardian, optional ID/password (a secure password is generated if left blank and shown **once** with a *Copy login details* button) — the enquiry is then marked Enrolled and linked to the new student. Phone and walk-in enquiries can be added by hand.

## Roles, role mapping and switching
Roles: **student · faculty · admin · fsadmin** (finance & accounts). A person can hold **several** (tick them in *Users → Edit*; one is the *default role at login*, stored in `user_student.user_role`; all of them are listed in `user_roles`). After login anyone with more than one role gets a **role switcher** (student dashboard header and staff sidebar) and the portal changes with the role — e.g. a founder can be Admin, Finance admin and Faculty with one login. The active role is re-checked against the database on **every request**, so removing a role takes effect immediately without logging the person out. The default role is always kept in the mapping by a database trigger; an admin cannot remove their own Admin role. Bulk import accepts several roles in one cell (`faculty|admin`, first = default).

## Fees & accounting (finance admin only)
Everything under **Collect fees / Fee plans / Fee reports** and the `/api/admin/fees/*` APIs requires the **fsadmin** role — an ordinary admin, faculty and students cannot see or call any of it (an admin who should see fees must also be given the Finance admin role). Finance actions are also left out of the normal Audit log and shown only in *Fee reports → Activity log*.
- **Plans:** a plan is a list of instalments (name, amount, due date). **Assign** to a whole batch/programme in one click — people who already have it are skipped, and a live preview shows who will be affected.
- **Student ledger:** each student's schedule shows every instalment as *paid / partial / pending / overdue*. Payments settle the **oldest instalment first**; discounts and scholarships are negative charges applied the same way; overpayment shows as **advance**. Add extra charges (study material…) or discounts at any time.
- **Collect:** amount (pre-filled with what is due next), date (not in the future), mode (cash · UPI · card · bank · cheque · online), reference (required for cheques). A numbered **receipt** (`R26000001`…) with the amount in words (lakh/crore) and the balance is shown and can be printed. A repeated click with the same amount/mode within a minute is refused, so money can't be recorded twice by accident.
- **Refunds** need a reason. **Nothing is ever deleted or edited:** a wrong payment is **cancelled with a reason** (the receipt number stays on file, stamped CANCELLED) — the database itself refuses edits and deletes of payments, and a student with money records can't be deleted, only deactivated.
- **Reports:** Outstanding, Overdue, Collection (period, by mode, CSV), and the finance Activity log. The dashboard shows collected today / this month / this **financial year (Apr–Mar)**, outstanding, overdue, recent receipts and the most overdue students.
- Fee amounts are calculated in whole paise, so totals never drift. Students do not see fee details anywhere in the app.

## Roles & access
| | student | faculty | admin | fsadmin |
|---|:-:|:-:|:-:|:-:|
| Exams, results, tasks, attendance (own) | ✓ | ✓ | ✓  |
| Classes & attendance, homework, announcements — **own only** for faculty, everything for admin | | ✓ | ✓  |
| Users (import/export), batches/subjects/years, timetable, programmes, exams, paper, keys, login activity, audit log, deletes | | | ✓  |
| Fee plans, collection, receipts, fee reports & finance activity | | | | ✓ |

## Database (db/schema.sql — 27 tables, re-runnable)
- **Structure & people:** `programmes`, `academic_years`, `batches`, `subjects`, `user_student` (login table: default role, programme, batch, guardian, notes, last login), `user_roles` (every role a person may switch to), `enquiries`, `login_attempts`, `audit_log`
- **Fees (fsadmin only):** `fee_plans`, `fee_dues`, `fee_payments` (+ receipt numbering; payments can only be cancelled, never edited or deleted)
- **Exams:** `exams`, `exam_questions`, `exam_images`, `answer_keys`, `uniqdata` (raw submissions), `exam_results`, `exam_question_stats`
- **Teaching:** `classes`, `attendance_records` (+ legacy `attendance`, kept only for the one-time copy), `timetable_slots`, `announcements`, `class_feedback`, `tasks`, `task_submissions`
The schema has been executed on a real PostgreSQL: on an empty database, twice in a row, and on an old-style database with duplicate emails, odd roles and old JSON attendance (migrated correctly, newest record winning). It also checks the programme/batch trigger, the unique email/ID rules, the attendance status rule and the single-current-year rule. Duplicate or messy legacy data never makes it fail — it prints a notice and carries on.

## Creating an exam + its question paper (all in the admin portal)
1. **Exams & results → New exam** (code, name, date, duration, password, programme). You are taken straight to the paper editor.
2. **Crop from PDF**: choose the question-paper PDF, then **drag a box around each question** (with its options). Every box is cut out at 2× resolution and becomes the next question. Page arrows / zoom / “Use whole page” are provided.
   **Upload images**: pick one image per question (added in file-name order: 1, 2, 10 …).
   You can mix both. Set the default type / section / options for new questions at the top (e.g. Maths · MCQ · 1,2,3,4), then fix individual questions or use **Set for Q 21 to 25 → Numerical** in bulk. Reorder with ↑ ↓, remove with ✕, or **Replace image** on one question.
3. **Save question paper**: images are uploaded one by one and stored in the database (`exam_images`), the question list in `exam_questions`. Re-open the page any time to edit; unused images are cleaned up automatically.
4. Go to **Answer key & results** after the exam (workflow above).

Existing papers are copied from `data/papers` + `data/images` into the database by `npm run setup`; after that those two folders can be deleted.

## Project layout
```
app/                 pages: / (login) · /dashboard (student) · /exam/[module] · /admin/*
app/api/             route handlers (student) and app/api/admin/* (staff, role-checked on every request)
components/          student UI + components/admin/*
public/pdf.worker.min.js   (pdf.js worker for the cropper)
lib/                 hasura client · sessions · auth guard · exams · scoring · key parser · process.ts (result engine)
db/schema.sql        all tables · scripts/setup.mjs (migration) · scripts/extract-images.mjs
```

## Security notes
- Sessions are signed httpOnly cookies holding only the user id; role, programme and active status are read from the DB on every request, so deactivating a user or changing a role takes effect immediately.
- Exam passwords, answer keys and question images are never sent to the browser before they are needed. The exam timer is fixed server-side.
- Passwords are bcrypt-hashed (legacy plain text is upgraded at first login). Other tools that read `user_student.password` as plain text will stop working for upgraded users.
- The 15-minute lock is per ID typed: it stops guessing, but someone could also deliberately lock a student out for a while — admins can see it under Login activity.
- Admin users page returns no passwords; a blank password field on edit keeps the current one.

## Tested / not tested
- **Real PostgreSQL:** the whole schema (above), every `on_conflict` constraint name the code uses, and every field name used in the GraphQL queries were checked against the actual tables.
- **Browser + mock Hasura:** login, lockout, registration, bulk import, student home feed (classes, exams, homework, announcements, results, unread count), profile edit and password change, faculty “my day”, attendance marking with permission checks (faculty cannot open another's class), exam flow, key upload → automatic results, question-wise review, paper editor (PDF crop / image upload), landing page.
- **Not run against your real Hasura:** run `npm run setup` on a staging copy first. Admin pages for batches, timetable, announcements, tasks and the student 360 page were type-checked and built, and their APIs follow the same tested patterns, but were not click-tested with real data.
