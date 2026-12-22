/**
 * All the text on the public home page lives here — edit this file to change the website content.
 * (Taken from the original index.html.)
 */
export const SITE = {
  name: "UNIC Academy",
  tagline: "CLARITY 🧠 CONFIDENCE 💪🏽 CONQUER 🏆",
  pillars: [
    ["CLARITY", "🧠", "Every concept explained from the basics, until nothing is left unclear."],
    ["CONFIDENCE", "💪🏽", "Regular tests, personal mentoring and practice that build exam-day confidence."],
    ["CONQUER", "🏆", "Turn the preparation into a rank, an admission and a career."],
  ],
  since: 2012,
  place: "Tirunelveli, Tamil Nadu",
  headline: "Empowering students for GATE · IIT JAM · JEE · NEET",
  intro: "Started during Navarathiri 2012 with just 4 students in Tirunelveli. Today, UNIC Academy has guided 1000+ students in GATE, IIT JAM, JEE, NEET, Engineering and Science subjects.",
  stats: [["1000+", "Students"], ["12+", "Years"], ["1100+", "Videos"], ["2012", "Founded"]],
  vision: "World-class knowledge with strong moral values that empower students in academic, professional and personal lives.",
  mission: ["Outcome-based education with employability focus", "Build confidence through competitive exam training", "Create lifelong learners adaptable to new technologies"],
  why: [
    ["Expert faculty", "Faculty from IITs, NITs and reputed institutions"],
    ["Personal mentorship", "Individual attention for every student"],
    ["Regular evaluation", "Periodic tests and progress tracking"],
    ["Complete coverage", "Basics to advanced level"],
    ["Exam-focused practice", "Previous Year Questions (PYQ) and shortcut techniques"],
    ["On-time syllabus", "Timely syllabus completion"],
  ],
  programs: ["GATE", "IIT JAM", "JEE", "NEET", "Engineering subjects"],
  modes: ["Online classes", "Offline classes"],
  stories: [
    { name: "Kathir", result: "M.Sc · NIT Trichy", via: "IIT JAM" },
    { name: "Gopinath", result: "Ph.D · IIT Madras", via: "" },
    { name: "Nandha Kumar", result: "M.E · Anna University", via: "TANCA Rank 1" },
    { name: "Madasamy", result: "Government Polytechnic Lecturer", via: "TRB" },
  ],
  youtube: {
    blurb: "Free quality education through UNIC Academy and Arun's Idea — 1100+ videos in Tamil and English, reaching learners across the globe.",
    channels: [
      { name: "UNIC Academy", about: "GATE · IIT JAM · JEE · NEET · Engineering", handle: "youtube.com/@unicacademy1173", url: "https://www.youtube.com/@unicacademy1173" },
      { name: "Arun's Idea", about: "Concepts, ideas and education in Tamil", handle: "youtube.com/@arunsidea6897", url: "https://www.youtube.com/@arunsidea6897" },
    ],
  },
  founder: {
    name: "Arun Sundara Nayagam D",
    line: "Ph.D. Scholar · IIT Madras  |  Founder · UNIC Academy  |  GATE AIR 12 (2022)",
    about: "Ph.D. scholar at IIT Madras (Ocean Engineering), founder of UNIC Academy, and a dedicated educationist with 12+ years of teaching experience.",
    quote: "To lead the organization into excellence through dedicated hard work, innovative ideas, and continuous learning in a dynamic educational environment.",
    roles: ["Founder", "Educationist", "Lecturer", "Researcher"],
    education: [["Ph.D. – Ocean Engineering", "IIT Madras · Pursuing"], ["M.E. Engineering Design", "CEG, Anna University"], ["B.E. Mechanical Engineering", "Noorul Islam College"], ["Higher Secondary", "Cathedral HSS, Tirunelveli"]],
    skills: ["AutoCAD", "ANSYS", "Pro-E", "Python", "MATLAB", "Fortran", "LaTeX", "MS Office"],
    achievements: [["AIR 12 – GATE 2022", "All India Rank 12 in GATE"], ["GATE 2011–2024", "Consistent qualifier · 13 years"], ["IIT JAM Physics", "Qualified 2018 & 2019"], ["MITx Certifications", "Online certifications from MIT"]],
  },
  contact: { place: "Tirunelveli, Tamil Nadu", email: "davidarun112@gmail.com", phone: "+91 90034 09796" },
  portal: [
    ["Weekly tests", "Take full-length JEE / NEET style tests online with a real exam timer."],
    ["Question-wise review", "See every question with your answer, the key, time spent and how the class did."],
    ["Progress tracking", "Rank, grade, section analysis and attendance — all in one place."],
    ["Tasks & notes", "Assignments, class notes and recordings shared by your faculty."],
  ],
} as const;
