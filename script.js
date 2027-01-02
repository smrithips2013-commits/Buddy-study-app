import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
// --- FIREBASE SETUP ---
const firebaseConfig = {
  apiKey: "AIzaSyCptZkf0Tgd6WoEDAzWJzGjUcAEk9D6cRc",
  authDomain: "buddy-cosmohacks.firebaseapp.com",
  projectId: "buddy-cosmohacks",
  storageBucket: "buddy-cosmohacks.firebasestorage.app",
  messagingSenderId: "518907864850",
  appId: "1:518907864850:web:ede88e776ee8bc25b4b5cb",
  measurementId: "G-JHHTDDQ4EF"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();

let currentUser = null;

// --- DEFAULT SAMPLE DATA ---
const DEFAULT_SUBJECTS = [
  { name: "Math", score: 64 },
  { name: "Science", score: 76 },
  { name: "English", score: 92 },
  { name: "Hindi", score: 85 }
];

const DEFAULT_TASKS = [
  { id: 1, text: "Math test", subject: "Math" },
  { id: 2, text: "English Essay", subject: "English" },
  { id: 3, text: "Science worksheet", subject: "Science" },
  { id: 4, text: "Algebra practice", subject: "Math" },
  { id: 5, text: "Hindi poem revision", subject: "Hindi" },
  { id: 6, text: "Physics formulas", subject: "Science" },
  { id: 7, text: "Grammar exercises", subject: "English" }
];

const MOOD_SETTINGS = {
  low: {
    minutes: 15,
    limit: 2,
    label: "Pomodoro timer (Low energy)",
    quote: "“Small steps still move you forward”"
  },
  normal: {
    minutes: 25,
    limit: 4,
    label: "Pomodoro timer",
    quote: "“Consistency is key”"
  },
  exam: {
    minutes: 45,
    limit: 6,
    label: "Pomodoro timer (Exam mode)",
    quote: "“Focus on what matters most”"
  }
};

// --- APP STATE ---
let subjects = JSON.parse(localStorage.getItem("buddy_subjects")) || [...DEFAULT_SUBJECTS];
let tasks = JSON.parse(localStorage.getItem("buddy_tasks")) || [...DEFAULT_TASKS];
let dates = JSON.parse(localStorage.getItem("buddy_dates")) || getDefaultDates();
function offsetDateStr(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

const DEFAULT_SYLLABUS = [
  {
    id: "ut1",
    name: "Unit Test 1",
    date: offsetDateStr(4),
    chapters: {
      Math: [
        { name: "Real Numbers", done: true },
        { name: "Polynomials", done: false },
        { name: "Linear Equations", done: false }
      ],
      Science: [
        { name: "Chemical Reactions", done: true },
        { name: "Life Processes", done: false }
      ]
    }
  },
  {
    id: "sa1",
    name: "Term 1 Exam",
    date: offsetDateStr(18),
    chapters: {
      English: [{ name: "First Flight Ch 1-3", done: false }],
      Hindi: [{ name: "Sparsh Padya Ch 1-2", done: false }]
    }
  }
];

let syllabusTests = JSON.parse(localStorage.getItem("buddy_syllabus")) || DEFAULT_SYLLABUS;
let activeTestId = syllabusTests[0]?.id || null;
let routineItems = JSON.parse(localStorage.getItem("buddy_routine")) || [];

let currentMood = localStorage.getItem("buddy_mood") || "normal";
let showAllTasks = false;

let savedTimeLeft = localStorage.getItem("buddy_timer_left");
let timeLeft = savedTimeLeft !== null ? Number(savedTimeLeft) : MOOD_SETTINGS[currentMood].minutes * 60;
let timerInterval = null;
let activeDateType = "exam";

function getDefaultDates() {
  const exam = new Date();
  exam.setDate(exam.getDate() + 5);
  const holiday = new Date();
  holiday.setDate(holiday.getDate() + 5);
  return {
    exam: exam.toISOString().split("T")[0],
    holiday: holiday.toISOString().split("T")[0]
  };
}

async function saveState() {
  localStorage.setItem("buddy_subjects", JSON.stringify(subjects));
  localStorage.setItem("buddy_tasks", JSON.stringify(tasks));
  localStorage.setItem("buddy_dates", JSON.stringify(dates));
  localStorage.setItem("buddy_mood", currentMood);
  localStorage.setItem("buddy_syllabus", JSON.stringify(syllabusTests));
  localStorage.setItem("buddy_routine", JSON.stringify(routineItems));

  if (currentUser) {
    try {
      await setDoc(doc(db, "users", currentUser.uid), {
        subjects,
        tasks,
        dates,
        currentMood,
        syllabusTests,
        routineItems
      }, { merge: true });
    } catch (err) {
      console.error("Error syncing to Firestore:", err);
    }
  }
}

function saveTimerState(endTime, remainingSecs) {
  if (endTime) {
    localStorage.setItem("buddy_timer_end", String(endTime));
  } else {
    localStorage.removeItem("buddy_timer_end");
  }
  localStorage.setItem("buddy_timer_left", String(remainingSecs));
}

// --- FIREBASE AUTH & FIRST-TIME WELCOME MODAL ---
function updateAuthUI() {
  const authBtn = document.getElementById("auth-bar-btn");
  const guestNote = document.getElementById("guest-grade-note");

  if (currentUser) {
    const firstName = currentUser.displayName ? currentUser.displayName.split(" ")[0] : "Account";
    if (authBtn) authBtn.textContent = `Sign Out (${firstName})`;
    if (guestNote) guestNote.style.display = "none";
  } else {
    if (authBtn) authBtn.textContent = "Sign In";
    if (guestNote) guestNote.style.display = "block";
  }
}

async function signInWithGoogle() {
  try {
    localStorage.setItem("buddy_seen_welcome", "true");
    const toast = document.getElementById("grade-prompt-toast");
    if (toast) toast.style.display = "none";
    await signInWithPopup(auth, provider);
  } catch (err) {
    console.error("Google sign-in error:", err);
  }
}

async function handleAuthBarClick() {
  if (currentUser) {
    await signOut(auth);
  } else {
    await signInWithGoogle();
  }
}

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  updateAuthUI();

  if (user) {
    try {
      const snap = await getDoc(doc(db, "users", user.uid));
      if (snap.exists()) {
        const data = snap.data();
        if (Array.isArray(data.subjects)) subjects = data.subjects;
        if (Array.isArray(data.tasks)) tasks = data.tasks;
        if (data.dates) dates = data.dates;
        if (data.currentMood) currentMood = data.currentMood;
        if (Array.isArray(data.syllabusTests)) { syllabusTests = data.syllabusTests; activeTestId = syllabusTests[0]?.id || null; }
        if (Array.isArray(data.routineItems)) routineItems = data.routineItems;
      } else {
        await saveState();
      }
      populateSubjectDropdown();
      updateMoodUI();
      renderTasks();
      updateCountdowns();
      if (document.getElementById("grades-modal").style.display === "flex") {
        renderGradesList();
      }
    } catch (err) {
      console.error("Error loading user data:", err);
    }
  } else {
    if (!localStorage.getItem("buddy_seen_welcome")) {
      const toast = document.getElementById("grade-prompt-toast");
      if (toast) toast.style.display = "flex";
    }
  }
});


// --- INITIALIZE APP ---
function initBuddy() {
  populateSubjectDropdown();
  updateMoodUI();
  restoreTimerIfRunning();
  renderTasks();
  updateCountdowns();
  updateAuthUI();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initBuddy);
} else {
  initBuddy();
}
// --- MOOD CHECK-IN & DATA-DRIVEN PREDICTION ---
function selectMood(mood) {
  currentMood = mood;
  showAllTasks = false;
  saveState();

  pauseTimer();
  timeLeft = MOOD_SETTINGS[mood].minutes * 60;
  saveTimerState(null, timeLeft);
  updateTimerDisplay();

  updateMoodUI();
  renderTasks();
}

function updateMoodUI() {
  document.querySelectorAll(".mood-row").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mood === currentMood);
  });

  const cfg = MOOD_SETTINGS[currentMood];
  const timerLabel = document.getElementById("timer-label");
  const quoteText = document.getElementById("quote-text");
  if (timerLabel) timerLabel.textContent = cfg.label;
  if (quoteText) quoteText.textContent = cfg.quote;
}

function getSubjectScore(subjectName) {
  const found = subjects.find((s) => s.name === subjectName);
  return found ? Number(found.score) : 75;
}

function getDaysUntil(dateStr) {
  if (!dateStr) return 999;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(dateStr + "T00:00:00");
  return Math.ceil((target - today) / (1000 * 60 * 60 * 24));
}

function getNearestSyllabusDaysForSubject(subjectName) {
  let minDays = 999;
  syllabusTests.forEach((test) => {
    if (test.date && test.chapters && test.chapters[subjectName]?.some((c) => !c.done)) {
      const d = getDaysUntil(test.date);
      if (d >= 0 && d < minDays) minDays = d;
    }
  });
  return minDays;
}

function getTaskPriorityScore(task) {
  const dueDays = getDaysUntil(task.dueDate);
  const syllabusDays = getNearestSyllabusDaysForSubject(task.subject);
  const score = getSubjectScore(task.subject);

  const dueBonus = dueDays <= 0 ? 1000 : dueDays === 1 ? 700 : dueDays <= 3 ? 400 : Math.max(0, 150 - dueDays * 5);
  const syllabusBonus = syllabusDays <= 2 ? 300 : syllabusDays <= 7 ? 150 : 0;

  let moodBonus = 0;
  if (currentMood === "exam") moodBonus = (100 - score) * 2;
  else if (currentMood === "low") moodBonus = score * 2;
  else moodBonus = 100 - score;

  return dueBonus + syllabusBonus + moodBonus;
}

function getPrioritizedTasks() {
  return [...tasks].sort((a, b) => getTaskPriorityScore(b) - getTaskPriorityScore(a));
}

function formatDueBadge(dateStr) {
  if (!dateStr) return "";
  const d = getDaysUntil(dateStr);
  if (d < 0) return "Overdue";
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  return `${d}d left`;
}

function renderTasks() {
  const listEl = document.getElementById("task-list");
  const toggleBtn = document.getElementById("toggle-all-btn");
  if (!listEl) return;

  const prioritized = getPrioritizedTasks();
  const limit = MOOD_SETTINGS[currentMood].limit;
  const visible = showAllTasks ? prioritized : prioritized.slice(0, limit);

  listEl.innerHTML = "";

  visible.forEach((task) => {
    const score = getSubjectScore(task.subject);
    const dueLabel = formatDueBadge(task.dueDate);
    const li = document.createElement("li");
    li.className = "canva-task-item";
    li.onclick = () => completeTask(task.id);
    li.title = `${task.subject} (${score}%)${dueLabel ? " • Due: " + dueLabel : ""} — Click to complete`;

    li.innerHTML = `
      <span class="task-bullet-text">${escapeHtml(task.text)}</span>
      ${dueLabel ? `<span class="task-due-badge">${escapeHtml(dueLabel)}</span>` : ""}
      <span class="task-sub-badge">${escapeHtml(task.subject)}</span>
      <span class="brown-circle"></span>
    `;
    listEl.appendChild(li);
  });

  if (toggleBtn) {
    if (prioritized.length > limit) {
      toggleBtn.style.display = "inline-block";
      toggleBtn.textContent = showAllTasks
        ? `Back to smart view (${limit})`
        : `Show all tasks (${prioritized.length})`;
    } else {
      toggleBtn.style.display = "none";
    }
  }
}

function toggleShowAllTasks() {
  showAllTasks = !showAllTasks;
  renderTasks();
}

function toggleAddForm() {
  const form = document.getElementById("inline-add-form");
  if (!form) return;
  const isHidden = form.style.display === "none";
  form.style.display = isHidden ? "flex" : "none";
  if (isHidden) {
    document.getElementById("task-input").focus();
  }
}

function addTask(e) {
  e.preventDefault();
  const input = document.getElementById("task-input");
  const select = document.getElementById("task-subject");
  const dueInput = document.getElementById("task-due-date");
  const text = input.value.trim();
  const dueDate = dueInput.value;

  if (!text || !dueDate) return;

  tasks.push({
    id: Date.now(),
    text: text,
    subject: select.value,
    dueDate: dueDate
  });

  input.value = "";
  dueInput.value = "";
  document.getElementById("inline-add-form").style.display = "none";
  saveState();
  renderTasks();
}


function completeTask(id) {
  tasks = tasks.filter((t) => t.id !== id);
  saveState();
  renderTasks();
}

// --- POMODORO TIMER + GENTLE CHIME (ACCURATE ACROSS TABS) ---
function updateTimerDisplay() {
  const display = document.getElementById("timer-display");
  if (!display) return;
  const mins = Math.floor(timeLeft / 60);
  const secs = timeLeft % 60;
  const formatted = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  display.textContent = `${formatted} mins`;

  if (timerInterval !== null) {
    document.title = `(${formatted}) Buddy — Study Companion`;
  } else {
    document.title = "Buddy — Study Companion";
  }
}

function tickTimer(endTime) {
  const remainingMs = endTime - Date.now();
  timeLeft = Math.max(0, Math.ceil(remainingMs / 1000));
  updateTimerDisplay();

  if (timeLeft <= 0) {
    clearInterval(timerInterval);
    timerInterval = null;
    saveTimerState(null, 0);
    playGentleChime();
    const display = document.getElementById("timer-display");
    if (display) display.textContent = "Done! 🎉";
    document.title = "Done! 🎉 Buddy — Study Companion";
  }
}

function startTimer() {
  if (timerInterval !== null) return;
  if (timeLeft <= 0) {
    timeLeft = MOOD_SETTINGS[currentMood].minutes * 60;
  }

  const endTime = Date.now() + timeLeft * 1000;
  saveTimerState(endTime, timeLeft);

  tickTimer(endTime);
  timerInterval = setInterval(() => tickTimer(endTime), 250);
}

function pauseTimer() {
  if (timerInterval !== null) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  saveTimerState(null, timeLeft);
  updateTimerDisplay();
}

function resetTimer() {
  pauseTimer();
  timeLeft = MOOD_SETTINGS[currentMood].minutes * 60;
  saveTimerState(null, timeLeft);
  updateTimerDisplay();
}

function restoreTimerIfRunning() {
  const storedEnd = Number(localStorage.getItem("buddy_timer_end"));
  if (storedEnd) {
    const remainingMs = storedEnd - Date.now();
    if (remainingMs > 0) {
      timeLeft = Math.ceil(remainingMs / 1000);
      timerInterval = setInterval(() => tickTimer(storedEnd), 250);
      tickTimer(storedEnd);
    } else {
      timeLeft = 0;
      saveTimerState(null, 0);
      const display = document.getElementById("timer-display");
      if (display) display.textContent = "Done! 🎉";
    }
  } else {
    updateTimerDisplay();
  }
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && timerInterval !== null) {
    const storedEnd = Number(localStorage.getItem("buddy_timer_end"));
    if (storedEnd) tickTimer(storedEnd);
  }
});

function playGentleChime() {
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const notes = [523.25, 659.25];

    notes.forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime + idx * 0.25);

      gain.gain.setValueAtTime(0.15, audioCtx.currentTime + idx * 0.25);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + idx * 0.25 + 0.85);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(audioCtx.currentTime + idx * 0.25);
      osc.stop(audioCtx.currentTime + idx * 0.25 + 0.85);
    });
  } catch (err) {
    // Ignore if audio is blocked
  }
}

// --- SUBJECT GRADES MODAL ---
function populateSubjectDropdown() {
  const select = document.getElementById("task-subject");
  if (!select) return;
  select.innerHTML = "";
  subjects.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = s.name;
    opt.textContent = s.name;
    select.appendChild(opt);
  });
}

function openGradesModal() {
  renderGradesList();
  document.getElementById("grades-modal").style.display = "flex";
}

function closeGradesModal() {
  saveState();
  populateSubjectDropdown();
  renderTasks();
  document.getElementById("grades-modal").style.display = "none";
}

function renderGradesList() {
  const list = document.getElementById("grades-list");
  if (!list) return;
  list.innerHTML = "";

  subjects.forEach((sub, index) => {
    const row = document.createElement("div");
    row.className = "grade-item";

    const nameSpan = document.createElement("span");
    nameSpan.textContent = sub.name;

    const rightDiv = document.createElement("div");

    const scoreInput = document.createElement("input");
    scoreInput.type = "number";
    scoreInput.min = "0";
    scoreInput.max = "100";
    scoreInput.value = sub.score;
    scoreInput.onchange = function () {
      updateScore(index, this.value);
    };

    rightDiv.appendChild(scoreInput);
    rightDiv.appendChild(document.createTextNode(" % "));

    if (subjects.length > 1) {
      const delBtn = document.createElement("button");
      delBtn.className = "del-sub";
      delBtn.textContent = "✕";
      delBtn.onclick = function () {
        removeSubject(index);
      };
      rightDiv.appendChild(delBtn);
    }

    row.appendChild(nameSpan);
    row.appendChild(rightDiv);
    list.appendChild(row);
  });
}

function updateScore(index, val) {
  let num = parseInt(val, 10);
  if (isNaN(num)) num = 75;
  subjects[index].score = Math.max(0, Math.min(100, num));
  saveState();
}

function addSubject(e) {
  e.preventDefault();
  const nameInput = document.getElementById("new-sub-name");
  const scoreInput = document.getElementById("new-sub-score");
  const name = nameInput.value.trim();
  const score = parseInt(scoreInput.value, 10);

  if (!name || isNaN(score)) return;

  const clampedScore = Math.max(0, Math.min(100, score));
  const existing = subjects.find((s) => s.name.toLowerCase() === name.toLowerCase());

  if (existing) {
    existing.score = clampedScore;
  } else {
    subjects.push({
      name,
      score: clampedScore
    });
  }

  nameInput.value = "";
  scoreInput.value = "";
  saveState();
  renderGradesList();
}

function removeSubject(index) {
  subjects.splice(index, 1);
  saveState();
  renderGradesList();
}

// --- AUTOMATED EXAM & HOLIDAY COUNTDOWN ARROWS ---
function updateCountdowns() {
  updateSingleArrow("exam", dates.exam, "exam-days");
  updateSingleArrow("holiday", dates.holiday, "holiday-days");
}
function updateSingleArrow(type, dateStr, pillId) {
  const pill = document.getElementById(pillId);
  if (!pill) return;
  if (!dateStr) {
    pill.textContent = "Set date";
    return;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(dateStr + "T00:00:00");
  const diffDays = Math.ceil((target - today) / (1000 * 60 * 60 * 24));

  if (diffDays > 0) {
    pill.textContent = diffDays + " " + (diffDays === 1 ? "day" : "days");
  } else if (diffDays === 0) {
    pill.textContent = "Today!";
  } else {
    pill.textContent = "0 days";
  }
}

function openDateModal(type) {
  activeDateType = type;
  document.getElementById("date-modal-title").textContent =
    type === "exam" ? "Set Exam Date" : "Set Holiday Date";
  document.getElementById("target-date-input").value = dates[type] || "";
  document.getElementById("date-modal").style.display = "flex";
}

function closeDateModal() {
  document.getElementById("date-modal").style.display = "none";
}

function saveTargetDate() {
  const val = document.getElementById("target-date-input").value;
  if (val) {
    dates[activeDateType] = val;
    saveState();
    updateCountdowns();
  }
  closeDateModal();
}

function dismissGradeToast() {
  localStorage.setItem("buddy_seen_welcome", "true");
  const toast = document.getElementById("grade-prompt-toast");
  if (toast) toast.style.display = "none";
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}
// --- MINI TASK SPRINT TIMER ---
let miniDurationSecs = Number(localStorage.getItem("buddy_mini_mins") || 5) * 60;
let miniTimeLeft = miniDurationSecs;
let miniInterval = null;

function updateMiniTimerDisplay() {
  const el = document.getElementById("mini-timer-display");
  if (!el) return;
  const m = Math.floor(miniTimeLeft / 60);
  const s = miniTimeLeft % 60;
  el.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function setMiniTimerMinutes(val) {
  let mins = parseInt(val, 10);
  if (isNaN(mins) || mins < 1) mins = 5;
  mins = Math.min(120, mins);
  localStorage.setItem("buddy_mini_mins", String(mins));
  pauseMiniTimer();
  miniDurationSecs = mins * 60;
  miniTimeLeft = miniDurationSecs;
  updateMiniTimerDisplay();
}

function startMiniTimer() {
  if (miniInterval !== null) return;
  if (miniTimeLeft <= 0) miniTimeLeft = miniDurationSecs;
  const end = Date.now() + miniTimeLeft * 1000;
  miniInterval = setInterval(() => {
    miniTimeLeft = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    updateMiniTimerDisplay();
    if (miniTimeLeft <= 0) {
      clearInterval(miniInterval);
      miniInterval = null;
      playGentleChime();
      const el = document.getElementById("mini-timer-display");
      if (el) el.textContent = "Done! ⚡";
    }
  }, 250);
}

function pauseMiniTimer() {
  if (miniInterval !== null) {
    clearInterval(miniInterval);
    miniInterval = null;
  }
}

function resetMiniTimer() {
  pauseMiniTimer();
  miniTimeLeft = miniDurationSecs;
  updateMiniTimerDisplay();
}

// --- EXAM SYLLABUS TRACKER ---
function openSyllabusModal() {
  populateSyllabusSubjectDropdown();
  renderSyllabusModal();
  document.getElementById("syllabus-modal").style.display = "flex";
}

function closeSyllabusModal() {
  saveState();
  renderTasks();
  document.getElementById("syllabus-modal").style.display = "none";
}

function populateSyllabusSubjectDropdown() {
  const sel = document.getElementById("syllabus-subject-select");
  if (!sel) return;
  sel.innerHTML = "";
  subjects.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = s.name;
    opt.textContent = s.name;
    sel.appendChild(opt);
  });
}

function renderSyllabusModal() {
  const grid = document.getElementById("test-type-grid");
  const header = document.getElementById("active-test-header");
  const content = document.getElementById("syllabus-content");
  if (!grid || !header || !content) return;

  if (!syllabusTests.some((t) => t.id === activeTestId)) {
    activeTestId = syllabusTests[0]?.id || null;
  }

  grid.innerHTML = "";
  syllabusTests.forEach((test) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "test-pill-btn" + (test.id === activeTestId ? " active" : "");
    const d = getDaysUntil(test.date);
    const badge = test.date ? (d === 0 ? " • Today!" : d > 0 ? ` • ${d}d` : "") : "";
    btn.textContent = `${test.name}${badge}`;
    btn.onclick = () => {
      activeTestId = test.id;
      renderSyllabusModal();
    };
    grid.appendChild(btn);
  });

  const activeTest = syllabusTests.find((t) => t.id === activeTestId);
  if (!activeTest) {
    header.innerHTML = "<span>Add a test type above to start!</span>";
    content.innerHTML = "";
    return;
  }

  header.innerHTML = `
    <span>${escapeHtml(activeTest.name)}</span>
    <div>
      Date: <input type="date" value="${activeTest.date || ""}" onchange="updateActiveTestDate(this.value)" />
      ${syllabusTests.length > 1 ? `<button type="button" class="del-sub" onclick="deleteActiveTestType()" title="Delete test">✕</button>` : ""}
    </div>
  `;

  content.innerHTML = "";
  const subNames = Object.keys(activeTest.chapters || {});
  if (subNames.length === 0) {
    content.innerHTML = `<p class="modal-desc" style="text-align:center;">No chapters added yet—paste chapters above!</p>`;
    return;
  }

  subNames.forEach((sub) => {
    const chList = activeTest.chapters[sub] || [];
    const doneCount = chList.filter((c) => c.done).length;
    const card = document.createElement("div");
    card.className = "syllabus-sub-card";
    card.innerHTML = `<div class="syllabus-sub-header"><span>${escapeHtml(sub)}</span><span>${doneCount}/${chList.length} done</span></div>`;

    chList.forEach((ch, idx) => {
      const row = document.createElement("div");
      row.className = "chapter-row" + (ch.done ? " done" : "");
      row.onclick = () => toggleSyllabusChapter(sub, idx);
      row.innerHTML = `
        <span class="chapter-name">${escapeHtml(ch.name)}</span>
        <span class="chapter-check">${ch.done ? "✓" : ""}</span>
      `;
      card.appendChild(row);
    });
    content.appendChild(card);
  });
}

function addTestType(e) {
  e.preventDefault();
  const nameInput = document.getElementById("new-test-name");
  const dateInput = document.getElementById("new-test-date");
  const name = nameInput.value.trim();
  if (!name) return;

  const newTest = {
    id: "test_" + Date.now(),
    name,
    date: dateInput.value || "",
    chapters: {}
  };
  syllabusTests.push(newTest);
  activeTestId = newTest.id;
  nameInput.value = "";
  dateInput.value = "";
  saveState();
  renderSyllabusModal();
}

function updateActiveTestDate(val) {
  const activeTest = syllabusTests.find((t) => t.id === activeTestId);
  if (activeTest) {
    activeTest.date = val;
    saveState();
    renderSyllabusModal();
    renderTasks();
  }
}

function deleteActiveTestType() {
  syllabusTests = syllabusTests.filter((t) => t.id !== activeTestId);
  activeTestId = syllabusTests[0]?.id || null;
  saveState();
  renderSyllabusModal();
  renderTasks();
}

function addSyllabusChapters(e) {
  e.preventDefault();
  const activeTest = syllabusTests.find((t) => t.id === activeTestId);
  const sub = document.getElementById("syllabus-subject-select").value;
  const input = document.getElementById("syllabus-chapters-input");
  const raw = input.value.trim();
  if (!activeTest || !sub || !raw) return;

  const items = raw.split(/,|\n/).map((s) => s.trim()).filter(Boolean);
  if (!activeTest.chapters[sub]) activeTest.chapters[sub] = [];
  items.forEach((chName) => {
    activeTest.chapters[sub].push({ name: chName, done: false });
  });

  input.value = "";
  saveState();
  renderSyllabusModal();
  renderTasks();
}

function toggleSyllabusChapter(sub, idx) {
  const activeTest = syllabusTests.find((t) => t.id === activeTestId);
  if (!activeTest || !activeTest.chapters[sub]?.[idx]) return;
  activeTest.chapters[sub][idx].done = !activeTest.chapters[sub][idx].done;
  saveState();
  renderSyllabusModal();
  renderTasks();
}

// --- AUTO-GENERATED TODAY'S SMART ROUTINE ---
function openRoutineModal() {
  if (routineItems.length === 0) generateSmartRoutine();
  renderRoutineModal();
  document.getElementById("routine-modal").style.display = "flex";
}

function closeRoutineModal() {
  saveState();
  document.getElementById("routine-modal").style.display = "none";
}

function regenerateRoutine() {
  generateSmartRoutine();
  renderRoutineModal();
}

function generateSmartRoutine() {
  const prioritized = getPrioritizedTasks();
  const mins = MOOD_SETTINGS[currentMood].minutes;
  const plan = [];

  if (prioritized[0]) {
    const t1 = prioritized[0];
    const sylDays = getNearestSyllabusDaysForSubject(t1.subject);
    const reason = t1.dueDate
      ? `Due ${formatDueBadge(t1.dueDate)} • ${t1.subject}`
      : sylDays < 999
      ? `Upcoming test in ${sylDays}d`
      : `Top priority for ${currentMood} mode`;
    plan.push({ id: "r1", block: `${mins}m Focus`, title: `${t1.text} (${t1.subject})`, reason, done: false });
  }

  let nextChapter = null;
  const sortedTests = [...syllabusTests].filter((t) => t.date).sort((a, b) => getDaysUntil(a.date) - getDaysUntil(b.date));
  for (const test of sortedTests) {
    for (const [sub, list] of Object.entries(test.chapters || {})) {
      const pending = list.find((c) => !c.done);
      if (pending) {
        nextChapter = { sub, chapter: pending.name, testName: test.name, days: getDaysUntil(test.date) };
        break;
      }
    }
    if (nextChapter) break;
  }

  if (nextChapter) {
    plan.push({
      id: "r2",
      block: `${mins}m Syllabus`,
      title: `${nextChapter.sub}: ${nextChapter.chapter}`,
      reason: `For ${nextChapter.testName} (${nextChapter.days <= 0 ? "Today!" : "in " + nextChapter.days + "d"})`,
      done: false
    });
  }

  if (prioritized[1]) {
    const t2 = prioritized[1];
    plan.push({
      id: "r3",
      block: "10m Sprint",
      title: `${t2.text} (${t2.subject})`,
      reason: `Use the ⚡ Task Sprint timer for a quick win`,
      done: false
    });
  }

  routineItems = plan;
  saveState();
}

function renderRoutineModal() {
  const listEl = document.getElementById("routine-list");
  const subEl = document.getElementById("routine-subtitle");
  if (!listEl || !subEl) return;

  subEl.textContent = `Tailored for ${currentMood.toUpperCase()} mode using your task due dates, syllabus exams & subject marks:`;
  listEl.innerHTML = "";

  if (routineItems.length === 0) {
    listEl.innerHTML = `<p class="modal-desc" style="text-align:center;">Add tasks or syllabus chapters to auto-generate your routine!</p>`;
    return;
  }

  routineItems.forEach((item, idx) => {
    const row = document.createElement("div");
    row.className = "routine-item" + (item.done ? " done" : "");
    row.onclick = () => {
      routineItems[idx].done = !routineItems[idx].done;
      saveState();
      renderRoutineModal();
    };
    row.innerHTML = `
      <div>
        <div><strong>${escapeHtml(item.title)}</strong></div>
        <div class="routine-reason">${escapeHtml(item.reason)}</div>
      </div>
      <span class="routine-time-badge">${escapeHtml(item.block)}</span>
    `;
    listEl.appendChild(row);
  });
}

// --- EXPOSE FUNCTIONS TO INLINE HTML ONCLICK HANDLERS ---
Object.assign(window, {
  setMiniTimerMinutes,
  startMiniTimer,
  pauseMiniTimer,
  resetMiniTimer,
  openSyllabusModal,
  closeSyllabusModal,
  addTestType,
  updateActiveTestDate,
  deleteActiveTestType,
  addSyllabusChapters,
  toggleSyllabusChapter,
  openRoutineModal,
  closeRoutineModal,
  regenerateRoutine,
  selectMood,
  startTimer,
  pauseTimer,
  resetTimer,
  toggleAddForm,
  addTask,
  completeTask,
  toggleShowAllTasks,
  openDateModal,
  closeDateModal,
  saveTargetDate,
  openGradesModal,
  closeGradesModal,
  addSubject,
  removeSubject,
  dismissGradeToast,
  signInWithGoogle,
  handleAuthBarClick
});
