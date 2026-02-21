// ======================
// Utils
// ======================
function shuffleArray(arr){
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--){
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function shuffleQuestionChoices(q){
  if (!q.choices || typeof q.correct !== "number") return q;
  const correctText = q.choices[q.correct];
  const mixed = shuffleArray(q.choices);
  const newCorrect = mixed.indexOf(correctText);
  return { ...q, choices: mixed, correct: newCorrect };
}

function uniqueThemes(list){
  return [...new Set(list.map(x => x.theme))].sort();
}

function filterTaxi(list){
  return list.filter(q => {
    const t = (q.theme || "").toLowerCase();
    const tags = (q.tags || []).join(" ").toLowerCase();
    const qt = (q.q || "").toLowerCase();
    return !t.includes("taxi") && !tags.includes("taxi") && !qt.includes("taxi");
  });
}

function formatTime(s){
  const m = Math.floor(s/60);
  const ss = s%60;
  return String(m).padStart(2,"0") + ":" + String(ss).padStart(2,"0");
}

function normalizeText(s){
  return String(s || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[’']/g, "'")
    .normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

// ======================
// Elements
// ======================
const modeLabel = document.getElementById("modeLabel");
const progressLabel = document.getElementById("progressLabel");
const timerLabel = document.getElementById("timerLabel");

const btnCourse = document.getElementById("btnCourse");
const btnExam = document.getElementById("btnExam");

const examSettings = document.getElementById("examSettings");
const examMinutes = document.getElementById("examMinutes");
const examCount = document.getElementById("examCount");

const themeList = document.getElementById("themeList");
const btnStartAll = document.getElementById("btnStartAll");
const btnExamBlank = document.getElementById("btnExamBlank");

const quizBox = document.getElementById("quizBox");
const questionTitle = document.getElementById("questionTitle");
const questionText = document.getElementById("questionText");
const answersEl = document.getElementById("answersEl");
const feedbackEl = document.getElementById("feedbackEl");

const checkBtn = document.getElementById("checkBtn");
const nextBtn = document.getElementById("nextBtn");
const endBtn = document.getElementById("endBtn");

const resultBox = document.getElementById("resultBox");
const scoreText = document.getElementById("scoreText");
const correctionEl = document.getElementById("correctionEl");
const retryWrongBtn = document.getElementById("retryWrongBtn");
const restartBtn = document.getElementById("restartBtn");

// ======================
// State
// ======================
let MODE = "course"; // course | exam
let allQuestions = filterTaxi(window.QUESTIONS || []);

let deck = [];
let idx = 0;
let score = 0;
let wrongIds = [];
let selected = new Set();
let checked = false;
let currentQ = null;

let timer = null;
let secondsLeft = 0;

// ======================
// Home
// ======================
function stopTimer(){
  if (timer) clearInterval(timer);
  timer = null;
  timerLabel.classList.add("hidden");
}

function goHome(){
  stopTimer();
  quizBox.classList.add("hidden");
  resultBox.classList.add("hidden");

  modeLabel.textContent = "Mode : —";
  progressLabel.textContent = "—";
  timerLabel.textContent = "⏱ 00:00";

  renderThemes();
}

function renderThemes(){
  themeList.innerHTML = "";

  const themes = uniqueThemes(allQuestions);

  if (themes.length === 0){
    themeList.innerHTML = "<b>⚠️ Aucun thème</b> (questions.js vide ou erreur)";
    return;
  }

  themes.forEach(t => {
    const btn = document.createElement("button");
    btn.className = "btn secondary";
    btn.textContent = t;
    btn.onclick = () => startQuiz({ theme: t });
    themeList.appendChild(btn);
  });
}

// ======================
// Quiz
// ======================
function startTimer(){
  timerLabel.classList.remove("hidden");
  timerLabel.textContent = "⏱ " + formatTime(secondsLeft);

  stopTimer();
  timerLabel.classList.remove("hidden");

  timer = setInterval(() => {
    secondsLeft--;
    timerLabel.textContent = "⏱ " + formatTime(secondsLeft);
    if (secondsLeft <= 0){
      finish();
    }
  }, 1000);
}

function startQuiz({ theme=null }){
  score = 0;
  wrongIds = [];
  idx = 0;

  let list = [...allQuestions];
  if (theme) list = list.filter(q => q.theme === theme);

  // mélange des questions en examen
  if (MODE === "exam"){
    list = shuffleArray(list);
    const n = Math.max(1, parseInt(examCount.value || "40", 10));
    list = list.slice(0, n);
  }

  deck = list;

  if (deck.length === 0){
    alert("Aucune question.");
    return;
  }

  quizBox.classList.remove("hidden");
  resultBox.classList.add("hidden");

  modeLabel.textContent = "Mode : " + (MODE === "exam" ? "Examen" : "Cours");
  progressLabel.textContent = `0/${deck.length}`;

  if (MODE === "exam"){
    const mins = Math.max(1, parseInt(examMinutes.value || "60", 10));
    secondsLeft = mins * 60;
    startTimer();
  } else {
    stopTimer();
  }

  renderQuestion();
}

function renderQuestion(){
  let q = deck[idx];
  if (!q) return finish();

  // ✅ mélange des réponses uniquement pour QCM
  if (q.type !== "qrc"){
    q = shuffleQuestionChoices(q);
    deck[idx] = q;
  }
  currentQ = q;

  progressLabel.textContent = `${idx+1}/${deck.length}`;
  questionTitle.textContent = `Question ${idx+1}`;
  questionText.textContent = q.q;

  answersEl.innerHTML = "";
  selected = new Set();
  checked = false;

  feedbackEl.classList.add("hidden");
  feedbackEl.innerHTML = "";

  checkBtn.disabled = true;
  nextBtn.disabled = true;

  // QRC
  if (q.type === "qrc"){
    const input = document.createElement("input");
    input.className = "qrcInput";
    input.type = "text";
    input.placeholder = "Écris ta réponse ici…";
    answersEl.appendChild(input);
    input.addEventListener("input", () => {
      checkBtn.disabled = normalizeText(input.value).length === 0;
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !checkBtn.disabled) checkAnswer();
    });
    return;
  }

  const isMulti = q.type === "multi";

  q.choices.forEach((label, i) => {
    const wrap = document.createElement("label");
    wrap.className = "choice";

    const input = document.createElement("input");
    input.type = isMulti ? "checkbox" : "radio";
    input.name = "answer";
    input.value = String(i);

    const span = document.createElement("span");
    span.textContent = label;

    wrap.appendChild(input);
    wrap.appendChild(span);
    answersEl.appendChild(wrap);

    input.addEventListener("change", () => {
      selected = new Set();
      document.querySelectorAll('input[name="answer"]').forEach(inp => {
        if (inp.checked) selected.add(parseInt(inp.value, 10));
      });
      checkBtn.disabled = selected.size === 0;
    });
  });
}

function getCorrectIndexes(q){
  return (q.type === "multi") ? q.correct : [q.correct];
}

function checkAnswer(){
  const q = currentQ || deck[idx];
  if (!q || checked) return;

  checked = true;

  // QRC check
  if (q.type === "qrc"){
    const input = answersEl.querySelector("input");
    const user = normalizeText(input ? input.value : "");
    const answers = Array.isArray(q.answers) ? q.answers : [q.answer];
    const ok = answers.some(a => normalizeText(a) === user);

    if (ok) score++;
    else wrongIds.push(q.id);

    if (MODE === "course"){
      feedbackEl.classList.remove("hidden");
      const good = (Array.isArray(q.answers) ? q.answers[0] : q.answer);
      feedbackEl.innerHTML = ok ? "✅ Bonne réponse" : ("❌ Mauvaise réponse. Réponse attendue : <b>" + (good || "") + "</b>");
    }

    nextBtn.disabled = false;
    checkBtn.disabled = true;
    return;
  }

  const correct = getCorrectIndexes(q);
  const ok = correct.length === selected.size && correct.every(x => selected.has(x));

  if (ok) score++;
  else wrongIds.push(q.id);

  if (MODE === "course"){
    document.querySelectorAll(".choice").forEach((c, i) => {
      if (correct.includes(i)) c.style.border = "2px solid green";
      if (selected.has(i) && !correct.includes(i)) c.style.border = "2px solid red";
    });

    feedbackEl.classList.remove("hidden");
    feedbackEl.innerHTML = ok ? "✅ Bonne réponse" : "❌ Mauvaise réponse";
  }

  nextBtn.disabled = false;
  checkBtn.disabled = true;
}

function nextQuestion(){
  if (!checked && MODE === "exam"){
    alert("Valide une réponse avant de passer ✅");
    return;
  }

  idx++;
  if (idx >= deck.length){
    finish();
  } else {
    renderQuestion();
  }
}

function finish(){
  stopTimer();
  quizBox.classList.add("hidden");
  resultBox.classList.remove("hidden");

  scoreText.textContent = `Score : ${score} / ${deck.length}`;

  correctionEl.innerHTML = "";
  if (wrongIds.length > 0){
    correctionEl.innerHTML = "Questions à revoir : " + wrongIds.join(", ");
  } else {
    correctionEl.innerHTML = "✅ Parfait ! aucune erreur.";
  }
}

// ======================
// Buttons
// ======================
btnCourse.onclick = () => {
  MODE = "course";
  examSettings.classList.add("hidden");
  goHome();
};

btnExam.onclick = () => {
  MODE = "exam";
  examSettings.classList.remove("hidden");
  goHome();
};

btnStartAll.onclick = () => startQuiz({ theme: null });

btnExamBlank.onclick = () => {
  MODE = "exam";
  examSettings.classList.remove("hidden");
  startQuiz({ theme: null });
};

checkBtn.onclick = checkAnswer;
nextBtn.onclick = nextQuestion;
endBtn.onclick = finish;

restartBtn.onclick = () => goHome();

retryWrongBtn.onclick = () => {
  const wrong = allQuestions.filter(q => wrongIds.includes(q.id));
  if (wrong.length === 0){
    alert("Aucune erreur ✅");
    return;
  }
  deck = wrong;
  idx = 0;
  score = 0;
  wrongIds = [];
  quizBox.classList.remove("hidden");
  resultBox.classList.add("hidden");
  renderQuestion();
};

// start
goHome();
