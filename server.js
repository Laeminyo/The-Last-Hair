const express = require("express");
const cors = require("cors");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static("public"));

const USERS_FILE = path.join(__dirname, "users.json");

// Create users.json automatically if it does not exist
if (!fs.existsSync(USERS_FILE)) {
  fs.writeFileSync(USERS_FILE, JSON.stringify({ users: [] }, null, 2));
}

function readUsers() {
  const data = fs.readFileSync(USERS_FILE, "utf-8");
  return JSON.parse(data);
}

function writeUsers(data) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(data, null, 2));
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    achievements: user.achievements,
    saves: user.saves,
    created_at: user.created_at
  };
}

function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({ message: "No token provided." });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    res.status(403).json({ message: "Invalid or expired token." });
  }
}
function createDefaultSave() {
  return {
    currentCard: "bearhand_001",

    chapter: "Bearhand",
    arcCompleted: false,
    ending: null,

    stats: {
      loyalty: "low",
      fear: "low",
      power: "Low",
      gold: 0,
      samTrust: 0
    },

    choices: {
      mayorKilled: null,
      samJoined: null
    },

    completedCards: [],

    lastSaved: null
  };
}
function normalizeSave(save) {
  const defaultSave = createDefaultSave();

  if (!save) {
    return defaultSave;
  }

  return {
    ...defaultSave,
    ...save,

    stats: {
      ...defaultSave.stats,
      ...(save.stats || {})
    },

    choices: {
      ...defaultSave.choices,
      ...(save.choices || {})
    },

    completedCards: save.completedCards || []
  };
}
// REGISTER
app.post("/api/register", async (req, res) => {
  const { username, email, password } = req.body || {};

  if (!username || !email || !password) {
    return res.status(400).json({ message: "All fields are required." });
  }

  if (password.length < 6) {
    return res.status(400).json({ message: "Password must be at least 6 characters." });
  }

  try {
    const data = readUsers();

    const usernameExists = data.users.find(
      user => user.username.toLowerCase() === username.toLowerCase()
    );

    const emailExists = data.users.find(
      user => user.email.toLowerCase() === email.toLowerCase()
    );

    if (usernameExists || emailExists) {
      return res.status(400).json({ message: "Username or email already exists." });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = {
      id: crypto.randomUUID(),
      username,
      email,
      password: hashedPassword,

      achievements: [],

      saves: createDefaultSave(),

      created_at: new Date().toISOString()
    };

    data.users.push(newUser);
    writeUsers(data);

    const token = jwt.sign(
      { id: newUser.id, username: newUser.username },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.status(201).json({
      message: "Registration successful.",
      token,
      user: publicUser(newUser)
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error." });
  }
});

// LOGIN
app.post("/api/login", async (req, res) => {
  const { email, password } = req.body || {};

  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required." });
  }

  try {
    const data = readUsers();

    const user = data.users.find(
      user => user.email.toLowerCase() === email.toLowerCase()
    );

    if (!user) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.json({
      message: "Login successful.",
      token,
      user: publicUser(user)
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error." });
  }
});

// PROFILE
app.get("/api/profile", verifyToken, (req, res) => {
  const data = readUsers();

  const user = data.users.find(user => user.id === req.user.id);

  if (!user) {
    return res.status(404).json({ message: "User not found." });
  }

  res.json({ user: publicUser(user) });
});

// GET SAVE
app.get("/api/save", verifyToken, (req, res) => {
  const data = readUsers();

  const userIndex = data.users.findIndex(user => user.id === req.user.id);

  if (userIndex === -1) {
    return res.status(404).json({ message: "User not found." });
  }

  data.users[userIndex].saves = normalizeSave(data.users[userIndex].saves);
  writeUsers(data);

  res.json({ saves: data.users[userIndex].saves });
});

// UPDATE SAVE
app.put("/api/save", verifyToken, (req, res) => {
  const newSave = req.body?.saves;

  if (!newSave) {
    return res.status(400).json({ message: "Save data is required." });
  }

  const data = readUsers();

  const userIndex = data.users.findIndex(user => user.id === req.user.id);

  if (userIndex === -1) {
    return res.status(404).json({ message: "User not found." });
  }

  const cleanSave = normalizeSave(newSave);
  cleanSave.lastSaved = new Date().toISOString();

  data.users[userIndex].saves = cleanSave;

  writeUsers(data);

  res.json({
    message: "Game saved.",
    saves: data.users[userIndex].saves
  });
});
// RESET SAVE / NEW GAME
app.post("/api/save/reset", verifyToken, (req, res) => {
  const data = readUsers();

  const userIndex = data.users.findIndex(user => user.id === req.user.id);

  if (userIndex === -1) {
    return res.status(404).json({ message: "User not found." });
  }

  data.users[userIndex].saves = createDefaultSave();
  data.users[userIndex].saves.lastSaved = new Date().toISOString();

  writeUsers(data);

  res.json({
    message: "New game started.",
    saves: data.users[userIndex].saves
  });
});
// UPDATE ACHIEVEMENTS
app.put("/api/achievements", verifyToken, (req, res) => {
  const achievements = req.body.achievements;

  if (!Array.isArray(achievements)) {
    return res.status(400).json({ message: "Achievements must be an array." });
  }

  const data = readUsers();

  const userIndex = data.users.findIndex(user => user.id === req.user.id);

  if (userIndex === -1) {
    return res.status(404).json({ message: "User not found." });
  }

  data.users[userIndex].achievements = achievements;

  writeUsers(data);

  res.json({
    message: "Achievements updated.",
    achievements: data.users[userIndex].achievements
  });
});

app.listen(PORT, () => {
  console.log(`The Last Heir server is running at http://localhost:${PORT}`);
});