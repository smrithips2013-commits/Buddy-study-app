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
let currentMood = localStorage.getItem("buddy_mood") || "normal";
let showAllTasks = false;
let hasSeenGradePrompt = false;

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

function saveState() {
  localStorage.setItem("buddy_subjects", JSON.stringify(subjects));
  localStorage.setItem("buddy_tasks", JSON.stringify(tasks));
  localStorage.setItem("buddy_dates", JSON.stringify(dates));
  localStorage.setItem("buddy_mood", currentMood);
}

function saveTimerState(endTime, remainingSecs) {
  if (endTime) {
    localStorage.setItem("buddy_timer_end", String(endTime));
  } else {
    localStorage.removeItem("buddy_timer_end");
  }
  localStorage.setItem("buddy_timer_left", String(remainingSecs));
}

// --- INITIALIZE APP ---
function initBuddy() {
  populateSubjectDropdown();
  updateMoodUI();
  restoreTimerIfRunning();
  renderTasks();
  updateCountdowns();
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
  maybeShowGradeToast();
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

function getPrioritizedTasks() {
  const list = [...tasks];

  if (currentMood === "low") {
    return list.sort((a, b) => getSubjectScore(b.subject) - getSubjectScore(a.subject));
  }

  if (currentMood === "exam") {
    return list.sort((a, b) => getSubjectScore(a.subject) - getSubjectScore(b.subject));
  }

  const sorted = list.sort((a, b) => getSubjectScore(a.subject) - getSubjectScore(b.subject));
  const balanced = [];
  let left = 0;
  let right = sorted.length - 1;
  while (left <= right) {
    if (left === right) {
      balanced.push(sorted[left]);
    } else {
      balanced.push(sorted[right], sorted[left]);
    }
    left++;
    right--;
  }
  return balanced;
}

// --- TO-DO LIST & TWO-WAY SHOW ALL TOGGLE ---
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
    const li = document.createElement("li");
    li.className = "canva-task-item";
    li.onclick = () => completeTask(task.id);
    li.title = `${task.subject} (${score}%) — Click to complete`;

    li.innerHTML = `
      <span class="task-bullet-text">${escapeHtml(task.text)}</span>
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
  const text = input.value.trim();

  if (!text) return;

  tasks.push({
    id: Date.now(),
    text: text,
    subject: select.value
  });

  input.value = "";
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

function maybeShowGradeToast() {
  if (hasSeenGradePrompt) return;
  const toast = document.getElementById("grade-prompt-toast");
  if (toast) toast.style.display = "flex";
}

function dismissGradeToast() {
  hasSeenGradePrompt = true;
  const toast = document.getElementById("grade-prompt-toast");
  if (toast) toast.style.display = "none";
}

function openGradesFromToast() {
  dismissGradeToast();
  openGradesModal();
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}
