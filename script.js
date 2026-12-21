// --- DEFAULT SAMPLE DATA (Matches your Canva prototype + extra tasks for demoing) ---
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

// --- LOAD SAVED STATE FROM localStorage ---
let subjects = JSON.parse(localStorage.getItem("buddy_subjects")) || [...DEFAULT_SUBJECTS];
let tasks = JSON.parse(localStorage.getItem("buddy_tasks")) || [...DEFAULT_TASKS];
let dates = JSON.parse(localStorage.getItem("buddy_dates")) || getDefaultDates();
let currentMood = localStorage.getItem("buddy_mood") || "normal";
let showAllTasks = false;

// Timer state
let timeLeft = MOOD_SETTINGS[currentMood].minutes * 60;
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

// --- INITIALIZE ON LOAD ---
window.addEventListener("DOMContentLoaded", () => {
  populateSubjectDropdown();
  updateMoodUI();
  updateTimerDisplay();
  renderTasks();
  updateCountdowns();
});

// --- MOOD CHECK-IN & DATA-DRIVEN PREDICTION ---
function selectMood(mood) {
  currentMood = mood;
  showAllTasks = false; // Automatically snap back to smart view
  saveState();

  pauseTimer();
  timeLeft = MOOD_SETTINGS[mood].minutes * 60;
  updateTimerDisplay();

  updateMoodUI();
  renderTasks();
}

function updateMoodUI() {
  document.querySelectorAll(".mood-row").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mood === currentMood);
  });

  const cfg = MOOD_SETTINGS[currentMood];
  document.getElementById("timer-label").textContent = cfg.label;
  document.getElementById("quote-text").textContent = cfg.quote;
}

function getSubjectScore(subjectName) {
  const found = subjects.find((s) => s.name === subjectName);
  return found ? Number(found.score) : 75;
}

function getPrioritizedTasks() {
  const list = [...tasks];

  if (currentMood === "low") {
    // Low Energy: highest-scoring subjects first (easy wins)
    return list.sort((a, b) => getSubjectScore(b.subject) - getSubjectScore(a.subject));
  }

  if (currentMood === "exam") {
    // Exam Mode: lowest-scoring subjects first (needs most focus)
    return list.sort((a, b) => getSubjectScore(a.subject) - getSubjectScore(b.subject));
  }

  // Normal Mode: balanced mix of strong and weak subjects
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

  if (prioritized.length > limit) {
    toggleBtn.style.display = "inline-block";
    toggleBtn.textContent = showAllTasks
      ? `Back to smart view (${limit})`
      : `Show all tasks (${prioritized.length})`;
  } else {
    toggleBtn.style.display = "none";
  }
}

function toggleShowAllTasks() {
  showAllTasks = !showAllTasks;
  renderTasks();
}

function toggleAddForm() {
  const form = document.getElementById("inline-add-form");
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

  if (!text) return; // Prevent empty task bug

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

// --- POMODORO TIMER + GENTLE CHIME ---
function updateTimerDisplay() {
  const mins = Math.floor(timeLeft / 60);
  const secs = timeLeft % 60;
  document.getElementById("timer-display").textContent =
    `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")} mins`;
}

function startTimer() {
  if (timerInterval !== null) return; // Prevent double-click speedup bug
  if (timeLeft <= 0) {
    timeLeft = MOOD_SETTINGS[currentMood].minutes * 60;
  }

  timerInterval = setInterval(() => {
    timeLeft--;
    updateTimerDisplay();

    if (timeLeft <= 0) {
      pauseTimer();
      playGentleChime();
      document.getElementById("timer-display").textContent = "Done! 🎉";
    }
  }, 1000);
}

function pauseTimer() {
  if (timerInterval !== null) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function resetTimer() {
  pauseTimer();
  timeLeft = MOOD_SETTINGS[currentMood].minutes * 60;
  updateTimerDisplay();
}

function playGentleChime() {
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const notes = [523.25, 659.25]; // Soft C5 -> E5 chime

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
  select.innerHTML = subjects
    .map((s) => `<option value="${escapeHtml(s.name)}">${escapeHtml(s.name)}</option>`)
    .join("");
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
  list.innerHTML = "";

  subjects.forEach((sub, index) => {
    const row = document.createElement("div");
    row.className = "grade-item";
    row.innerHTML = `
      <span>${escapeHtml(sub.name)}</span>
      <div>
        <input type="number" min="0" max="100" value="${sub.score}" onchange="updateScore(${index}, this.value)" /> %
        ${subjects.length > 1 ? `<button class="del-sub" onclick="removeSubject(${index})">✕</button>` : ""}
      </div>
    `;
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

  subjects.push({
    name,
    score: Math.max(0, Math.min(100, score))
  });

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

