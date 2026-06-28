console.log("Script loaded: script.js");

/* =========================
   AUTH: LOGIN / REGISTER
========================= */

const loginForm = document.getElementById("loginForm");

if (loginForm) {
  loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value.trim();

    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ email, password })
      });

      const data = await response.json();

      if (!response.ok) {
        alert(data.message || "Login failed.");
        return;
      }

      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));

      alert("Welcome back to Slongia, " + data.user.username + "!");
      window.location.href = "index.html";

    } catch (error) {
      console.error("Login error:", error);
      alert("Server is not responding. Is the server running?");
    }
  });
}

const registerForm = document.getElementById("registerForm");

if (registerForm) {
  registerForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const username = document.getElementById("registerUsername").value.trim();
    const email = document.getElementById("registerEmail").value.trim();
    const password = document.getElementById("registerPassword").value.trim();

    try {
      const response = await fetch("/api/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ username, email, password })
      });

      const data = await response.json();

      if (!response.ok) {
        alert(data.message || "Registration failed.");
        return;
      }

      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));

      alert("Account created. The heir enters Slongia.");
      window.location.href = "index.html";

    } catch (error) {
      console.error("Register error:", error);
      alert("Server is not responding. Is the server running?");
    }
  });
}


/* =========================
   DEFAULT SAVE
========================= */

const DEFAULT_SAVE = {
  currentCard: "bearhand_001",

  chapter: "Bearhand",
  arcCompleted: false,
  ending: null,

  stats: {
    loyalty: "Medium",
    fear: "Medium",
    power: "Low",
    gold: 0,
    samTrust: 0,
    eveTrust: 0
  },

  choices: {
    mayorKilled: null,
    samJoined: null,
    evidenceFound: null
  },
  achievements: [],
  completedCards: [],

  lastSaved: null
};

let gameState = structuredClone(DEFAULT_SAVE);


/* =========================
   SAVE SYSTEM
========================= */

function getToken() {
  return localStorage.getItem("token");
}

function requireLogin() {
  const token = getToken();

  if (!token) {
    window.location.href = "login.html";
    return false;
  }

  return true;
}

async function loadSave() {
  if (!requireLogin()) return null;

  try {
    const response = await fetch("/api/save", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${getToken()}`
      }
    });

    const data = await response.json();

    if (!response.ok) {
      alert(data.message || "Could not load save.");
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "login.html";
      return null;
    }

    gameState = normalizeGameState(data.saves);
    return gameState;
  } catch (error) {
    console.error("Load save error:", error);
    alert("Could not connect to server.");
    return null;
  }
}

async function saveGame() {
  if (!requireLogin()) return null;

  try {
    gameState.lastSaved = new Date().toISOString();

    const response = await fetch("/api/save", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${getToken()}`
      },
      body: JSON.stringify({
        saves: gameState
      })
    });

    const data = await response.json();

    if (!response.ok) {
      alert(data.message || "Could not save game.");
      return null;
    }

    gameState = normalizeGameState(data.saves);
    console.log("Game saved:", gameState);
    return gameState;

  } catch (error) {
    console.error("Save error:", error);
    alert("Could not connect to server.");
    return null;
  }
}

async function resetSave() {
  if (!requireLogin()) return null;

  try {
    const response = await fetch("/api/save/reset", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${getToken()}`
      }
    });

    const data = await response.json();

    if (!response.ok) {
      alert(data.message || "Could not start new game.");
      return null;
    }

    gameState = normalizeGameState(data.saves);
    console.log("Save reset:", gameState);
    return gameState;

  } catch (error) {
    console.error("Reset save error:", error);
    alert("Could not connect to server.");
    return null;
  }
}


/* =========================
   CARDS SYSTEM
========================= */
const statNames = {
  loyalty: "Loyalty",
  fear: "Fear",
  power: "Power",
  gold: "Gold",
  samTrust: "Sam Trust",
  eveTrust: "Eve Trust"
};

function showStatChanges(previousStats, currentStats) {
  for (const statName in currentStats) {
    const oldValue = previousStats[statName];
    const newValue = currentStats[statName];

    if (oldValue === newValue) continue;

    const displayName = statNames[statName] ?? statName;

    if (
      typeof oldValue === "number" &&
      typeof newValue === "number"
    ) {
      const difference = newValue - oldValue;

      showGamePopup({
        type: "stat",
        label: "State Changed",
        title:
          difference > 0
            ? `${displayName} Increased`
            : `${displayName} Decreased`,
        description:
          difference > 0
            ? `+${difference} ${displayName}`
            : `${difference} ${displayName}`,
        icon: difference > 0 ? "+" : "−"
      });

      continue;
    }

    showGamePopup({
      type: "stat",
      label: "State Changed",
      title: `${displayName} Changed`,
      description: `${oldValue} → ${newValue}`,
      icon: "◆"
    });
  }
}
function showBranchPopup(branchPopup) {
  if (!branchPopup) return;

  showGamePopup({
    type: "branch",
    label: "Path Chosen",
    title: branchPopup.title,
    description: branchPopup.description,
    icon: branchPopup.icon ?? "◇"
  });
}

function unlockAchievement(achievement) {
  if (!achievement || !achievement.id) return;

  gameState.achievements ??= [];

  if (gameState.achievements.includes(achievement.id)) {
    return;
  }

  gameState.achievements.push(achievement.id);

  showGamePopup({
    type: "achievement",
    label: "Achievement Unlocked",
    title: achievement.title,
    description: achievement.description,
    icon: achievement.icon ?? "★",
    duration: 3000
  });
}
function showGamePopup({
  type = "stat",
  label = "",
  title = "",
  description = "",
  icon = "◆",
  duration = 3500
}) {
  const container = document.getElementById("gamePopupContainer");
  const template = document.getElementById("gamePopupTemplate");

  if (!container || !template) return;

  const popup = template.content
    .firstElementChild
    .cloneNode(true);

  popup.classList.add(`popup-${type}`);

  popup.querySelector(".popup-label").textContent = label;
  popup.querySelector(".popup-title").textContent = title;
  popup.querySelector(".popup-description").textContent = description;
  popup.querySelector(".popup-icon").textContent = icon;

  const closeButton = popup.querySelector(".popup-close");

  function removePopup() {
    if (popup.classList.contains("is-hiding")) return;

    popup.classList.add("is-hiding");

    setTimeout(() => {
      popup.remove();
    }, 200);
  }

  closeButton.addEventListener("click", removePopup);

  container.appendChild(popup);

  setTimeout(removePopup, duration);
}
let allCards = [];
let card = null;

async function loadCards() {
  try {
    const response = await fetch("/cards.json");

    if (!response.ok) {
      throw new Error("Could not load cards.json");
    }

    const data = await response.json();
    allCards = data.cards || [];

  } catch (error) {
    console.error("Cards load error:", error);
    alert("Could not load story cards.");
  }
}

function findCurrentCard() {
  card = allCards.find(c => c.id === gameState.currentCard) || null;
}

function checkCondition(branch) {
  let actualValue;

  if (branch.stat) {
    actualValue = gameState.stats[branch.stat];
  }

  if (branch.choice) {
    actualValue = gameState.choices[branch.choice];
  }

  switch (branch.operator) {
    case ">":
      return actualValue > branch.value;

    case ">=":
      return actualValue >= branch.value;

    case "<":
      return actualValue < branch.value;

    case "<=":
      return actualValue <= branch.value;

    case "==":
      return actualValue == branch.value;

    case "===":
      return actualValue === branch.value;

    case "!=":
      return actualValue != branch.value;

    case "!==":
      return actualValue !== branch.value;

    default:
      console.warn("Unknown operator:", branch.operator);
      return false;
  }
}
const STATE_LEVELS = ["Low", "Medium", "High"];
function normalizeGameState(save) {
  save ??= structuredClone(DEFAULT_SAVE);
  save.stats ??= {};

  if (!STATE_LEVELS.includes(save.stats.loyalty)) {
    save.stats.loyalty = "Medium";
  }

  if (!STATE_LEVELS.includes(save.stats.fear)) {
    save.stats.fear = "Medium";
  }

  if (!STATE_LEVELS.includes(save.stats.power)) {
    save.stats.power = "Low";
  }

  if (typeof save.stats.gold !== "number") {
    save.stats.gold = 0;
  }

  if (typeof save.stats.samTrust !== "number") {
    save.stats.samTrust = 0;
  }

  if (typeof save.stats.eveTrust !== "number") {
    save.stats.eveTrust = 0;
  }

  save.choices ??= {};
  save.achievements ??= [];
  save.completedCards ??= [];

  return save;
}

function applyStatDelta(statName, delta) {
  const currentValue = gameState.stats[statName];

  // Gold, Sam Trust, Eve Trust, etc.
  if (typeof currentValue === "number") {
    gameState.stats[statName] = currentValue + delta;
    return;
  }

  // Loyalty, Fear and Power.
  if (STATE_LEVELS.includes(currentValue)) {
    const currentIndex = STATE_LEVELS.indexOf(currentValue);

    const nextIndex = Math.max(
      0,
      Math.min(STATE_LEVELS.length - 1, currentIndex + delta)
    );

    gameState.stats[statName] = STATE_LEVELS[nextIndex];
    return;
  }

  console.warn(`Cannot change unknown stat "${statName}"`, currentValue);
}
function applyEffects(effects) {
  if (!effects) return;

  if (effects.stats) {
    for (const statName in effects.stats) {
      gameState.stats[statName] = effects.stats[statName];
    }
  }

  if (effects.statsDelta) {
    for (const statName in effects.statsDelta) {
      applyStatDelta(
        statName,
        effects.statsDelta[statName]
      );
    }
  }

  if (effects.choices) {
    for (const choiceName in effects.choices) {
      gameState.choices[choiceName] = effects.choices[choiceName];
    }
  }

  if (effects.arcCompleted !== undefined) {
    gameState.arcCompleted = effects.arcCompleted;
  }

  if (effects.ending !== undefined) {
    gameState.ending = effects.ending;
  }
}


/* =========================
   UI UPDATE
========================= */

function updateStatsUI() {
  const goldValue = document.querySelector(".gold-value");
  const samTrustValue = document.querySelector(".sam-trust-value");
  const eveTrustValue = document.querySelector(".eve-trust-value");
  const eveTrustBox = document.getElementById("eveTrustBox");

  if (goldValue) {
    goldValue.textContent = gameState.stats.gold;
  }

  if (samTrustValue) {
    samTrustValue.textContent = gameState.stats.samTrust;
  } if (eveTrustValue) {
    eveTrustValue.textContent = gameState.stats.eveTrust ?? 0;
  }

  if (eveTrustBox) {
    const isSecondArc =
      gameState.currentCard?.startsWith("smallwave_") ||
      gameState.currentCard === "arc_2_complete";

    eveTrustBox.hidden = !isSecondArc;
  }

  const loyaltyLevel = document.querySelector(".state-level[data-stat='loyalty']");
  const fearLevel = document.querySelector(".state-level[data-stat='fear']");
  const powerLevel = document.querySelector(".state-level[data-stat='power']");

  if (loyaltyLevel) {
    loyaltyLevel.className = `state-level ${gameState.stats.loyalty.toLowerCase()}`;
  }

  if (fearLevel) {
    fearLevel.className = `state-level ${gameState.stats.fear.toLowerCase()}`;
  }

  if (powerLevel) {
    powerLevel.className = `state-level ${gameState.stats.power.toLowerCase()}`;
  }
}

function hideChoices() {
  const leftChoice = document.querySelector(".left-choice");
  const rightChoice = document.querySelector(".right-choice");

  if (leftChoice) leftChoice.style.display = "none";
  if (rightChoice) rightChoice.style.display = "none";
}

function showRestartButton(show) {
  const restartBtn = document.getElementById("restartBtn");

  if (restartBtn) {
    restartBtn.style.display = show ? "block" : "none";
  }
}

async function displayChoices() {
  findCurrentCard();

  if (!card) {
    console.error("Card not found:", gameState.currentCard);
    return;
  }

  if (card.type === "condition") {
    const correctBranch = card.branches.find(
      branch => checkCondition(branch)
    );

    if (!correctBranch) {
      console.error("No valid branch found for:", card.id);
      return;
    }
    showBranchPopup(correctBranch.popup);

    unlockAchievement(correctBranch.achievement);

    gameState.currentCard = correctBranch.nextCard;

    await saveGame();
    await displayChoices();
    return;
  }

  updateStatsUI();

  const storyTitle = document.querySelector(".story-title");
  const storyText = document.querySelector(".story-text");
  const leftChoice = document.querySelector(".left-choice");
  const rightChoice = document.querySelector(".right-choice");
  const choiceCards = document.querySelector(".choice-cards");

  if (!storyTitle || !storyText || !leftChoice || !rightChoice || !choiceCards) {
    return;
  }
  const playMain = document.querySelector(".play-main");

  if (card.image) {
    playMain.style.backgroundImage = `url(${card.image})`;
    playMain.style.backgroundSize = "cover";
    playMain.style.backgroundPosition = "center";
    playMain.style.backgroundRepeat = "no-repeat";
  } else {
    playMain.style.backgroundImage = "";
  }

  storyTitle.textContent = card.title;
  storyText.textContent = card.text;

  choiceCards.style.marginLeft = "";
  showRestartButton(false);

  if (card.type === "death") {
    hideChoices();
    showRestartButton(true);
    return;
  }

  if (!card.options || card.options.length === 0) {
    hideChoices();
    return;
  }

  leftChoice.style.display = "flex";
  leftChoice.querySelector(".choice-title").textContent = card.options[0].title;
  leftChoice.querySelector(".choice-desc").textContent = card.options[0].description;
  const cardleftimage = document.querySelector(".left-choice-image");
  const cardrightimage = document.querySelector(".right-choice-image");
  if (card.options[0].image) {
    cardleftimage.style.backgroundImage = `url(${card.options[0].image})`;
    cardleftimage.style.backgroundSize = "cover";
    cardleftimage.style.backgroundPosition = "center";
  } else {
    cardleftimage.style.backgroundImage = "";
  }
  if (card.options[1]) {
    rightChoice.style.display = "flex";
    rightChoice.querySelector(".choice-title").textContent = card.options[1].title;
    rightChoice.querySelector(".choice-desc").textContent = card.options[1].description;
    if (card.options[1].image) {
      cardrightimage.style.backgroundImage = `url(${card.options[1].image})`;
      cardrightimage.style.backgroundSize = "cover";
      cardrightimage.style.backgroundPosition = "center";
    } else {
      cardrightimage.style.backgroundImage = "";
    }
  } else {
    rightChoice.style.display = "none";
    choiceCards.style.marginLeft = "45%";
  }
}

function displayAchievements() {
  const achievementCards = document.querySelectorAll(
    ".achievement-card[data-achievement-id]"
  );

  const unlockedAchievements = new Set(
    gameState.achievements ?? []
  );

  achievementCards.forEach(card => {
    const achievementId = card.dataset.achievementId;

    const iconElement =
      card.querySelector(".achievement-icon");

    const titleElement =
      card.querySelector(".achievement-content h2");

    const descriptionElement =
      card.querySelector(".achievement-content p");

    const isUnlocked =
      unlockedAchievements.has(achievementId);

    if (isUnlocked) {
      card.classList.remove("locked");
      card.classList.add("unlocked");

      iconElement.textContent =
        card.dataset.icon || "★";

      titleElement.textContent =
        card.dataset.title || "Achievement";

      descriptionElement.textContent =
        card.dataset.description || "Achievement unlocked.";

    } else {
      card.classList.add("locked");
      card.classList.remove("unlocked");

      iconElement.textContent = "?";
      titleElement.textContent = "Unknown Fate";
      descriptionElement.textContent =
        "This achievement is hidden.";
    }
  });
}
async function initAchievementsPage() {
  const save = await loadSave();

  if (!save) return;

  gameState.achievements ??= [];

  displayAchievements();
}
/* =========================
   PLAYER ACTIONS
========================= */
function playSound(soundPath) {
  if (!soundPath) return;

  const sound = new Audio(soundPath);

  const effectsVolume =
    Number(localStorage.getItem("effectsVolume") ?? 70);

  sound.volume = effectsVolume / 100;

  sound.play().catch(error => {
    console.error("Sound could not play:", error);
  });
}
async function chooseOption(optionIndex) {
  if (!card || !card.options || !card.options[optionIndex]) {
    return;
  }

  const selectedOption = card.options[optionIndex];

  // Remember stats before applying the choice
  const previousStats = structuredClone(gameState.stats);

  if (!gameState.completedCards.includes(card.id)) {
    gameState.completedCards.push(card.id);
  }

  applyEffects(selectedOption.effects);
  playSound(selectedOption.sound);

  // Show only changed stats
  showStatChanges(previousStats, gameState.stats);

  gameState.currentCard = selectedOption.nextCard;

  await saveGame();
  await displayChoices();
}

async function retryDeathCard() {
  if (!card || card.type !== "death") return;

  gameState.currentCard = card.retryCard || "bearhand_001";

  await saveGame();
  await displayChoices();
}

async function startNewGame() {
  const confirmRestart = confirm("Start a new game? Your current progress will be lost.");

  if (!confirmRestart) return;

  const reset = await resetSave();

  if (reset) {
    await displayChoices();
  }
}


/* =========================
   INIT PLAY PAGE
========================= */

async function initGame() {
  await loadCards();

  const save = await loadSave();

  if (!save) return;

  await displayChoices();
}

document.addEventListener("DOMContentLoaded", () => {
  const isPlayPage = window.location.pathname.includes("play.html");

  if (!isPlayPage) {
    return;
  }

  const leftChoice = document.querySelector(".left-choice");
  const rightChoice = document.querySelector(".right-choice");
  const saveBtn = document.getElementById("saveBtn");
  const restartBtn = document.getElementById("restartBtn");
  const restartWholeBtn = document.getElementById("restartwholeBtn");

  if (leftChoice) {
    leftChoice.addEventListener("click", async () => {
      await chooseOption(0);
    });
  }

  if (rightChoice) {
    rightChoice.addEventListener("click", async () => {
      await chooseOption(1);
    });
  }

  if (saveBtn) {
    saveBtn.addEventListener("click", async () => {
      await saveGame();
      alert("Game saved.");
    });
  }

  if (restartBtn) {
    restartBtn.addEventListener("click", async () => {
      await retryDeathCard();
    });
  }

  if (restartWholeBtn) {
    restartWholeBtn.addEventListener("click", async () => {
      await startNewGame();
    });
  }

  initGame();
});


/* =========================
   OPTIONAL HOME START BUTTON
========================= */

const mainBtn = document.querySelector(".main-btn");

if (mainBtn) {
  mainBtn.addEventListener("click", async () => {
    const token = getToken();

    if (!token) {
      window.location.href = "login.html";
      return;
    }

    const confirmRestart = confirm("Start a new game? Your current progress will be lost.");

    if (!confirmRestart) {
      window.location.href = "play.html";
      return;
    }

    await resetSave();
    window.location.href = "play.html";
  });
}
const backgroundMusic = document.querySelector(".background-music");
let musicVolume = localStorage.getItem("musicVolume") / 100;
console.log("Music volume set to:", musicVolume);
if (localStorage.getItem("musicVolume") === null) {
  musicVolume = 0.5;
}

if (backgroundMusic) {
  backgroundMusic.volume = musicVolume;

  backgroundMusic.play().catch(() => {
    document.addEventListener(
      "click",
      () => backgroundMusic.play(),
      { once: true }
    );
  });
}
document.addEventListener("DOMContentLoaded", () => {
  const isAchievementsPage =
    window.location.pathname.includes("achievements.html");

  if (!isAchievementsPage) return;

  initAchievementsPage();
});