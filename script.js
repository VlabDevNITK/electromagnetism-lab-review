/* General Lab Review Template
   One repository per lab; one folder per experiment.
   Experiment content is loaded from config.json.
*/
const md = window.markdownit({ html: true, breaks: true });
if (window.texmath && window.katex) {
  md.use(window.texmath, { engine: window.katex, delimiters: "dollars" });
}

const SECTION_FILES = [
  ["Aim", "aim.md"],
  ["Apparatus", "apparatus.md"],
  ["Theory", "theory.md"],
  ["Pretest", "pretest.json"],
  ["Procedure", "procedure.md"],
  ["Simulation", "simulation/index.html"],
  ["Posttest", "posttest.json"],
  ["References", "references.md"],
  ["Contributors", "contributors.md"]
];

let appConfig = null;
let activeExperiment = null;
let activeFile = "aim.md";
let loadToken = 0;

const $ = (selector) => document.querySelector(selector);
const preview = $("#preview");

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
}

function showError(message) {
  preview.innerHTML = `<div class="error">${escapeHTML(message)}</div>`;
}

async function loadConfig() {
  const response = await fetch("./config.json", { cache: "no-store" });
  if (!response.ok) throw new Error(`Unable to load config.json (${response.status})`);
  const config = await response.json();
  if (!config.lab || !Array.isArray(config.experiments)) {
    throw new Error("Invalid config.json: expected lab and experiments.");
  }
  return config;
}

function experimentBasePath(experiment) {
  return `${experiment.path.replace(/\/+$/, "")}/`;
}

function renderExperimentList() {
  const container = $("#experimentList");
  container.replaceChildren();
  const enabledExperiments = appConfig.experiments.filter((exp) => exp.enabled !== false);
  enabledExperiments.forEach((experiment) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "experiment-link";
    button.dataset.experimentId = experiment.id;
    button.textContent = experiment.title;
    button.addEventListener("click", () => selectExperiment(experiment.id, true));
    // const rating = document.createElement("span");
    // rating.className = "experiment-rating";
    // rating.setAttribute("aria-label", "Not rated");
    // rating.textContent = "☆ ☆ ☆ ☆ ☆";
    item.append(button);
    container.appendChild(item);
  });
}

function showView(view) {
  document.body.classList.toggle("experiment-mode", view === "workspace");
  const landing = $("#landingView");
  const experiments = $("#experimentsView");
  const workspace = $("#workspaceView");
  const generic = $("#genericView");
  landing.hidden = view !== "introduction";
  experiments.hidden = view !== "experiments";
  workspace.hidden = view !== "workspace";
  generic.hidden = !["objective", "audience", "alignment", "feedback"].includes(view);
  document.querySelectorAll(".side-link").forEach((link) => link.classList.toggle("active", link.dataset.view === view));
  $("#sideNavigation").classList.remove("mobile-open");
  if (generic.hidden) return;
  const content = {
    objective: ["Objective", "To provide an interactive environment for understanding the principles and applications of electromagnetism through guided experiments."],
    audience: ["Target Audience", "Undergraduate students studying physics and electrical engineering, and learners exploring electromagnetic principles."],
    alignment: ["Course Alignment", "This lab supports undergraduate courses covering electrostatics, magnetism, electromagnetic induction, and alternating current."],
    feedback: ["Feedback", "Use the lab feedback and review channels to share suggestions about the learning material and experiment simulations."]
  }[view];
  $("#genericView").innerHTML = `<h2 class="lab-name">${content[0]}</h2><p class="landing-content">${content[1]}</p>`;
}

function setActiveCard(experimentId) {
  document.querySelectorAll(".experiment-link").forEach((card) => {
    card.classList.toggle("active", card.dataset.experimentId === experimentId);
  });
}

function availableFiles(experiment) {
  // Existing experiments remain complete by default.
  if (experiment.contentMode === "simulation-only") return ["simulation/index.html"];
  // apparatus.md is optional: the tab is offered only to experiments that declare it.
  return SECTION_FILES.map((section) => section[1])
    .filter((file) => file !== "apparatus.md" || experiment.hasApparatus)
    .concat("feedback");
}

function updateTabsForExperiment(experiment) {
  const allowed = new Set(availableFiles(experiment));
  document.querySelectorAll(".tab[data-file]").forEach((tab) => {
    // Set both hidden and display so existing stylesheet rules cannot reveal it.
    const visible = allowed.has(tab.dataset.file);
    tab.hidden = !visible;
    tab.style.display = visible ? "" : "none";
  });
}

function setActiveTab(file) {
  document.querySelectorAll(".tab").forEach((tab) => {
    const active = tab.dataset.file === file;
    tab.classList.toggle("active", active);
    if (active) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });
  $("#tabsMenu")?.classList.remove("show-tabs");
}

async function selectExperiment(experimentId, updateUrl = false) {
  const experiment = appConfig.experiments.find((item) => item.id === experimentId);
  if (!experiment) return;
  activeExperiment = experiment;
  setActiveCard(experiment.id);
  showView("workspace");
  $(".preview-title").textContent = experiment.title;
  updateTabsForExperiment(experiment);
  activeFile = availableFiles(experiment)[0] || "aim.md";
  setActiveTab(activeFile);
  if (updateUrl) {
    const url = new URL(window.location.href);
    url.searchParams.set("experiment", experiment.id);
    history.replaceState({}, "", url);
  }
  await loadSection(activeFile);
}

async function loadSection(file) {
  if (!activeExperiment) return;
  activeFile = file;
  setActiveTab(file);
  const token = ++loadToken;
  if (file === "feedback") {
    preview.innerHTML = '<p>Feedback for this experiment can be shared with the lab review team.</p>';
    return;
  }
  const url = new URL(`${experimentBasePath(activeExperiment)}${file}`, window.location.href);

  if (file.endsWith(".json")) {
    await loadQuiz(url, token);
  } else if (file.endsWith(".html")) {
    loadSimulation(url);
  } else {
    await loadMarkdown(url, token);
  }
}

async function loadMarkdown(url, token) {
  preview.innerHTML = '<div class="loading">Loading content…</div>';
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`File not found (${response.status})`);
    const markdown = await response.text();
    if (token !== loadToken) return;
    preview.innerHTML = md.render(markdown);
    const firstHeading = preview.querySelector("h1, h2");
    if (firstHeading && activeExperiment &&
        firstHeading.textContent.trim().toLowerCase() === activeExperiment.title.trim().toLowerCase()) {
      firstHeading.remove();
    }

    // Resolve relative media and links against the Markdown file, not the lab homepage.
    preview.querySelectorAll("img[src], a[href]").forEach((element) => {
      const attribute = element.tagName === "IMG" ? "src" : "href";
      const raw = element.getAttribute(attribute);
      if (!raw || /^(https?:|mailto:|tel:|data:|#|\/)/i.test(raw)) return;
      element.setAttribute(attribute, new URL(raw, url).href);
      if (element.tagName === "IMG") {
        element.loading = "lazy";
        element.onerror = () => { element.alt = `Image unavailable: ${raw}`; };
      } else {
        element.target = "_blank";
        element.rel = "noopener noreferrer";
      }
    });
  } catch (error) {
    if (token === loadToken) showError(`Unable to load ${url.pathname.split("/").pop()}: ${error.message}`);
  }
}

// Correct answer, explanation and "why others are wrong", laid out as in the lab manual.
function manualExplanation(question) {
  const details = document.createElement("details");
  details.className = "explanation-box";
  details.open = true;
  const add = (tag, text, parent = details) => {
    const element = document.createElement(tag);
    element.textContent = text;
    parent.appendChild(element);
    return element;
  };
  add("summary", "View explanations");
  const correct = question.correctAnswer;
  add("p", `Correct Answer: (${correct}) ${question.answers[correct]}`);
  add("p", "Explanation:");
  question.explanations[correct].split("\n").forEach((line) => {
    const paragraph = add("p", line.replace(/^\t/, ""));
    if (line.startsWith("\t")) paragraph.style.textAlign = "center";
  });
  add("p", "Why others are wrong:");
  Object.entries(question.explanations)
    .filter(([key]) => key !== correct)
    .forEach(([key, value]) => add("p", `(${key}) ${value}`));
  return details;
}

async function loadQuiz(url, token) {
  preview.innerHTML = '<div class="loading">Loading quiz…</div>';
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`File not found (${response.status})`);
    const data = await response.json();
    if (token !== loadToken) return;
    if (!Array.isArray(data.questions)) throw new Error("Quiz JSON must contain a questions array.");

    const wrapper = document.createElement("div");
    wrapper.className = "quiz-wrapper";
    data.questions.forEach((question, index) => {
      const card = document.createElement("section");
      card.className = "quiz-card";
      const heading = document.createElement("h3");
      heading.textContent = `Question ${index + 1}`;
      const prompt = document.createElement("p");
      prompt.className = "question-text";
      prompt.textContent = question.question || "Question text missing";
      card.append(heading, prompt);

      const options = document.createElement("div");
      options.className = "options";
      Object.entries(question.answers || {}).forEach(([key, value]) => {
        const option = document.createElement("div");
        option.className = `option ${key === question.correctAnswer ? "correct-option" : ""}`;
        option.textContent = `${key}: ${value}`;
        options.appendChild(option);
      });
      card.appendChild(options);

      if (data.layout === "manual") {
      card.appendChild(manualExplanation(question));
    } else if (question.explanations && typeof question.explanations === "object") {
        const details = document.createElement("details");
        details.className = "explanation-box";
        const summary = document.createElement("summary");
        summary.textContent = "View explanations";
        details.appendChild(summary);
        Object.entries(question.explanations).forEach(([key, value]) => {
          const explanation = document.createElement("p");
          explanation.textContent = `${key}: ${value}`;
          details.appendChild(explanation);
        });
        card.appendChild(details);
      }
      wrapper.appendChild(card);
    });
    preview.replaceChildren(wrapper);
  } catch (error) {
    if (token === loadToken) showError(`Unable to load quiz: ${error.message}`);
  }
}

function loadSimulation(url) {
  const wrapper = document.createElement("div");
  wrapper.className = "simulation-wrapper";
  if (activeExperiment.contentMode === "simulation-only") {
    const notice = document.createElement("div");
    notice.className = "content-status";
    notice.textContent = "Simulation available for review. Supporting experiment content has not yet been provided.";
    notice.style.cssText = "padding:12px 16px;margin:0 0 12px;border:1px solid #e5b85c;border-radius:8px;background:#fff8e6;color:#704d00;";
    wrapper.appendChild(notice);
  }
  const frame = document.createElement("iframe");
  frame.src = url.href;
  frame.className = "simulation-frame";
  frame.title = `${activeExperiment.title} simulation`;
  frame.setAttribute("allowfullscreen", "");
  const toolbar = document.createElement("div");
  toolbar.className = "simulation-toolbar";
  const link = document.createElement("a");
  link.href = url.href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "Open Fullscreen";
  toolbar.appendChild(link);
  wrapper.append(frame, toolbar);
  preview.replaceChildren(wrapper);
}

function toggleMenu() {
  $("#tabsMenu")?.classList.toggle("show-tabs");
}

function toggleExperiments() {
  const container = $("#experimentContainer");
  const arrow = $("#experimentArrow");
  if (!container) return;
  container.classList.toggle("closed");
  if (arrow) arrow.textContent = container.classList.contains("closed") ? "▶" : "▼";
}

function switchTab(event, file) {
  if (event) event.preventDefault();
  loadSection(file);
}

function openModal(type) {
  const overlay = $("#modalOverlay");
  const title = $("#modalTitle");
  const content = $("#modalContent");
  if (!overlay || !title || !content) return;
  title.textContent = type === "developers" ? "Lab Contributors" : "Review Guidelines";
  if (type === "developers") {
    const contributors = appConfig?.lab?.contributors || [];
    content.textContent = contributors.length
      ? contributors.map((person) => `${person.name || ""} – ${person.role || ""}`).join("\n")
      : "Contributor details will be maintained in the experiment's contributors.md file.";
  } else {
    content.innerHTML = "<ul class='guideline-list'><li>Verify theory accuracy</li><li>Validate pretest and posttest questions</li><li>Check simulation behaviour</li><li>Check content formatting and asset loading</li></ul>";
  }
  overlay.classList.add("show");
}

function closeModal() {
  $("#modalOverlay")?.classList.remove("show");
}

document.addEventListener("click", (event) => {
  if (event.target === $("#modalOverlay")) closeModal();
  const viewLink = event.target.closest(".side-link[data-view]");
  if (viewLink) { event.preventDefault(); showView(viewLink.dataset.view); $("#menuToggle")?.setAttribute("aria-expanded", "false"); }
  if (event.target.closest("#backToExperiments")) { event.preventDefault(); showView("experiments"); }
  if (event.target.closest("#labCrumb")) { event.preventDefault(); showView("introduction"); }
  const menuButton = event.target.closest("#menuToggle");
  if (menuButton) {
    const nav = $("#sideNavigation");
    nav?.classList.toggle("mobile-open");
    menuButton.setAttribute("aria-expanded", String(nav?.classList.contains("mobile-open") || false));
  }
  const tab = event.target.closest(".tab[data-file]");
  if (tab) switchTab(event, tab.dataset.file);
});

window.addEventListener("DOMContentLoaded", async () => {
  try {
    appConfig = await loadConfig();
    $("#labTitle").textContent = appConfig.lab.title || "Virtual Lab";
    $("#landingTitle").textContent = appConfig.lab.title || "Virtual Lab";
    $("#landingContent").textContent = appConfig.lab.description || "Explore the concepts through guided experiments, theory, procedures and interactive simulations.";
    document.title = `${appConfig.lab.title || "Virtual Lab"} – Virtual Labs`;
    showView("introduction");
    const deployment = $("#deploymentInfo");
    if (deployment) deployment.textContent = "Latest published lab version";
    renderExperimentList();

    const enabled = appConfig.experiments.filter((exp) => exp.enabled !== false);
    if (!enabled.length) {
      showError("No experiments are currently configured for this lab.");
      return;
    }
    const requestedId = new URLSearchParams(window.location.search).get("experiment");
    const requested = enabled.find((exp) => exp.id === requestedId);
    if (requested) await selectExperiment(requested.id, false);
    else showView("introduction");
  } catch (error) {
    console.error(error);
    showError(`Lab website could not be initialized: ${error.message}`);
  }
});
