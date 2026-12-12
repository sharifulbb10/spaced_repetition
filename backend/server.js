const multer = require("multer");
const express = require("express");
const cors = require("cors");
const argon2 = require("argon2");
const pool = require("./db");

const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const helmet = require("helmet");

const app = express();
const PORT = process.env.PORT || 4000;
const crypto = require("crypto"); // for password reset otp
const { v2: cloudinary } = require("cloudinary");

if (!process.env.JWT_SECRET) {
  console.error("JWT_SECRET is not set");
  process.exit(1);
}

app.set("trust proxy", 1); // needed behind Render's proxy
app.use(helmet());

require("dotenv").config();

function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Authentication required." });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    req.userId = Number(payload.sub);
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token." });
  }
}

// owernship of the question check
async function ownsQuestion(questionId, userId) {
  const { rows } = await pool.query(
    `SELECT 1
     FROM vault_questions q
     JOIN users_vault v ON v.vault_id = q.vault_id
     WHERE q.question_id = $1 AND v.user_id = $2`,
    [questionId, userId]
  );
  return rows.length > 0;
}

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
  })
);

app.use(express.json());

function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Authentication required." });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    req.userId = Number(payload.sub);
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token." });
  }
}

// must come BEFORE the routes
app.use(["/api/vaults", "/api/questions"], requireAuth);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many attempts. Please try again later." },
});
app.use(
  ["/api/auth/login", "/api/auth/signup", "/api/auth/forgot-password", "/api/auth/reset-password"],
  authLimiter
);

// Health / connection check
app.get("/health", async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT NOW() AS current_time");
    res.json({ ok: true, time: rows[0].current_time });
  } catch (err) {
    console.error("Database connection error:", err);
    res.status(500).json({ ok: false, error: "Database connection failed" });
  }
});

// Example Sign Up route matching your form fields
app.post("/api/auth/signup", async (req, res) => {
  const { fullName, username, email, password } = req.body;

  if (!fullName || !username || !email || !password) {
    return res.status(400).json({ error: "All fields are required" });
  }

  if (password.length < 8) {
    return res
      .status(400)
      .json({ error: "Password must be at least 8 characters." });
  }

  try {
    // Hash `password` with `argon2` or `bcryptjs` before inserting in real apps
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id, // Recommended variant resistant to GPU & side-channel attacks
    });

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedUsername = username.trim();

    const insertQuery = `
      INSERT INTO users (full_name, email, username, password_hash)
      VALUES ($1, $2, $3, $4)
      RETURNING user_id, full_name, email, username, is_active, created_at`;

    const { rows } = await pool.query(insertQuery, [
      fullName.trim(),
      normalizedEmail,
      normalizedUsername,
      passwordHash
    ]);

    return res.status(201).json({ user: rows[0] });
  } catch (err) {
    // PostgreSQL unique violation error code
    if (err.code === "23505") {
      return res
        .status(409)
        .json({ error: "An account with that email or username already exists" });
    }

    console.error("Sign up error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
});

// password verification during signing in

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required" });
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();
    const { rows } = await pool.query(
      `SELECT user_id, full_name, email, username, password_hash, is_active
      FROM users
      WHERE email = $1`,
      [normalizedEmail]
    );

    const user = rows[0];
    if (!user || !user.is_active) {
      return res.status(401).json({ error: "Invalid credentials or inactive account" });
    }

    const isValid = await argon2.verify(user.password_hash, password);
    if (!isValid) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    await pool.query(
      `UPDATE users SET last_login = NOW(), updated_at = NOW() WHERE user_id = $1`,
      [user.user_id]
    );

    // Omit password_hash from response
    const { password_hash, ...safeUser } = user;
    const token = jwt.sign({ sub: String(user.user_id) }, process.env.JWT_SECRET, {
      algorithm: "HS256",
      expiresIn: "7d",
    });
    return res.json({ user: safeUser, token });
  } catch (err) {
    console.error("Login error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
});

// this section is just to chech email service (password reset otp)

const sendEmail = require("./emailService");

// app.post("/send-test-email", async (req, res) => {

//     try {
//         const { email } = req.body;

//         await sendEmail(
//             email,
//             "Testing Email Service",
//             "Hello! Your email service is working."
//         );

//         res.json({
//             success: true,
//             message: "Email sent successfully"
//         });

//     } catch (error) {
//         console.error(error);

//         res.status(500).json({
//             success: false,
//             message: "Email delivery failed"
//         });
//     }
// });

// PASSWORD RESET - FORGET PASSWORD

// Step 1: Request OTP (checks if user exists, generates & emails 6-digit OTP)
app.post("/api/auth/forgot-password", async (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ error: "Email is required." });
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();

    const { rows } = await pool.query(
      `SELECT user_id, email, is_active FROM users WHERE email = $1`,
      [normalizedEmail]
    );

    const user = rows[0];

    // Return a generic message even if the email isn't found so attackers
    // cannot enumerate which emails are registered in your database.
    if (!user || !user.is_active) {
      return res.json({
        message: "If that email is registered, a 6-digit OTP has been sent.",
      });
    }

    // Invalidate any previous unused OTPs for this user
    await pool.query(
      `UPDATE password_reset_otps
       SET used_at = NOW()
       WHERE user_id = $1 AND used_at IS NULL`,
      [user.user_id]
    );

    const otp = crypto.randomInt(100000, 999999).toString();
    const otpHash = await argon2.hash(otp, { type: argon2.argon2id });
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await pool.query(
      `INSERT INTO password_reset_otps (user_id, otp_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [user.user_id, otpHash, expiresAt]
    );

    await sendEmail(
      user.email,
      "Your Password Reset OTP",
      `Your password reset code is ${otp}. It expires in 10 minutes. If you didn't request this, ignore this email.`
    );

    return res.json({
      message: "If that email is registered, a 6-digit OTP has been sent.",
    });
  } catch (err) {
    console.error("Forgot password error:", err);
    return res.status(500).json({ error: "Failed to process OTP request." });
  }
});

// Step 2: Verify OTP & update password
app.post("/api/auth/reset-password", async (req, res) => {
  const { email, otp, newPassword } = req.body;

  if (!email || !otp || !newPassword) {
    return res
      .status(400)
      .json({ error: "Email, OTP, and new password are required." });
  }

  if (newPassword.length < 8) {
    return res
      .status(400)
      .json({ error: "New password must be at least 8 characters." });
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();

    const userResult = await pool.query(
      `SELECT user_id, is_active FROM users WHERE email = $1`,
      [normalizedEmail]
    );
    const user = userResult.rows[0];

    if (!user || !user.is_active) {
      return res.status(400).json({ error: "Invalid or expired OTP." });
    }

    // Get latest unused, non-expired OTP record
    const otpResult = await pool.query(
      `SELECT id, otp_hash, attempts, expires_at
       FROM password_reset_otps
       WHERE user_id = $1
         AND used_at IS NULL
         AND expires_at > NOW()
       ORDER BY created_at DESC
       LIMIT 1`,
      [user.user_id]
    );

    const otpRecord = otpResult.rows[0];
    if (!otpRecord) {
      return res.status(400).json({ error: "OTP is invalid or has expired." });
    }

    if (otpRecord.attempts >= 5) {
      await pool.query(
        `UPDATE password_reset_otps SET used_at = NOW() WHERE id = $1`,
        [otpRecord.id]
      );
      return res
        .status(429)
        .json({ error: "Too many failed attempts. Please request a new OTP." });
    }

    const isOtpValid = await argon2.verify(otpRecord.otp_hash, otp.trim());
    if (!isOtpValid) {
      await pool.query(
        `UPDATE password_reset_otps
         SET attempts = attempts + 1
         WHERE id = $1`,
        [otpRecord.id]
      );
      return res.status(400).json({ error: "Invalid OTP." });
    }

    const newPasswordHash = await argon2.hash(newPassword, {
      type: argon2.argon2id,
    });

    // Update user's password and mark OTP as used
    await pool.query(
      `UPDATE users
       SET password_hash = $1, updated_at = NOW()
       WHERE user_id = $2`,
      [newPasswordHash, user.user_id]
    );

    await pool.query(
      `UPDATE password_reset_otps
       SET used_at = NOW()
       WHERE id = $1`,
      [otpRecord.id]
    );

    return res.json({
      message: "Password reset successful. You can now sign in.",
    });
  } catch (err) {
    console.error("Reset password error:", err);
    return res.status(500).json({ error: "Failed to reset password." });
  }
});

// VAULT SECTION

// Helper to validate hex color (#RRGGBB)
function isValidHexColor(color) {
  return typeof color === "string" && /^#[0-9A-Fa-f]{6}$/.test(color.trim());
}

// Get all active (non-archived) vaults for a user, including question count
app.get("/api/vaults", async (req, res) => {
  const userId = req.userId;

  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(400).json({ error: "Valid userId is required." });
  }

  try {
    const { rows } = await pool.query(
      `SELECT
         v.vault_id,
         v.user_id,
         v.vault_name,
         v.description,
         v.vault_color,
         v.is_archived,
         v.created_at,
         v.updated_at,
         COUNT(q.question_id) FILTER (WHERE COALESCE(q.is_archived, false) = false)::int AS question_count
       FROM users_vault v
       LEFT JOIN vault_questions q ON q.vault_id = v.vault_id
       WHERE v.user_id = $1
         AND COALESCE(v.is_archived, false) = false
       GROUP BY v.vault_id
       ORDER BY v.created_at DESC, v.vault_id DESC`,
      [userId]
    );

    return res.json({ vaults: rows });
  } catch (err) {
    console.error("Fetch vaults error:", err);
    return res.status(500).json({ error: "Failed to load vaults." });
  }
});

// Get a single vault by ID (for pre-filling edit form)
app.get("/api/vaults/:vaultId", async (req, res) => {
  const vaultId = Number(req.params.vaultId);
  const userId = req.userId;

  if (!Number.isInteger(vaultId) || vaultId <= 0 || !Number.isInteger(userId) || userId <= 0) {
    return res.status(400).json({ error: "Valid vaultId and userId are required." });
  }

  try {
    const { rows } = await pool.query(
      `SELECT vault_id, user_id, vault_name, description, vault_color, is_archived, created_at, updated_at
       FROM users_vault
       WHERE vault_id = $1 AND user_id = $2`,
      [vaultId, userId]
    );

    if (!rows[0]) {
      return res.status(404).json({ error: "Vault not found." });
    }

    return res.json({ vault: rows[0] });
  } catch (err) {
    console.error("Fetch single vault error:", err);
    return res.status(500).json({ error: "Failed to load vault." });
  }
});

// Create a new vault
app.post("/api/vaults", async (req, res) => {
  const { userId, vaultName, description, vaultColor } = req.body;
  const parsedUserId = req.userId;

  if (!Number.isInteger(parsedUserId) || parsedUserId <= 0) {
    return res.status(400).json({ error: "Valid userId is required." });
  }

  if (!vaultName || !vaultName.trim()) {
    return res.status(400).json({ error: "Vault Name is required." });
  }

  const normalizedColor = (vaultColor || "#0095ff").trim();
  if (!isValidHexColor(normalizedColor)) {
    return res
      .status(400)
      .json({ error: "Vault Color must be a valid 6-digit hex code (e.g. #0095ff)." });
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO users_vault (user_id, vault_name, description, vault_color)
       VALUES ($1, $2, $3, $4)
       RETURNING vault_id, user_id, vault_name, description, vault_color, is_archived, created_at, updated_at`,
      [
        parsedUserId,
        vaultName.trim(),
        description ? description.trim() : "",
        normalizedColor.toLowerCase(),
      ]
    );

    return res.status(201).json({
      vault: { ...rows[0], question_count: 0 },
    });
  } catch (err) {
    console.error("Create vault error:", err);
    return res.status(500).json({ error: "Failed to create vault." });
  }
});

// Update an existing vault's name, description, and color
app.put("/api/vaults/:vaultId", async (req, res) => {
  const vaultId = Number(req.params.vaultId);
  const { userId, vaultName, description, vaultColor } = req.body;
  const parsedUserId = req.userId;

  if (!Number.isInteger(vaultId) || vaultId <= 0 || !Number.isInteger(parsedUserId) || parsedUserId <= 0) {
    return res.status(400).json({ error: "Valid vaultId and userId are required." });
  }

  if (!vaultName || !vaultName.trim()) {
    return res.status(400).json({ error: "Vault Name is required." });
  }

  const normalizedColor = (vaultColor || "#0095ff").trim();
  if (!isValidHexColor(normalizedColor)) {
    return res
      .status(400)
      .json({ error: "Vault Color must be a valid 6-digit hex code (e.g. #0095ff)." });
  }

  try {
    const { rows } = await pool.query(
      `UPDATE users_vault
       SET vault_name = $1,
           description = $2,
           vault_color = $3,
           updated_at = NOW()
       WHERE vault_id = $4 AND user_id = $5
       RETURNING vault_id, user_id, vault_name, description, vault_color, is_archived, created_at, updated_at`,
      [
        vaultName.trim(),
        description ? description.trim() : "",
        normalizedColor.toLowerCase(),
        vaultId,
        parsedUserId,
      ]
    );

    if (!rows[0]) {
      return res.status(404).json({ error: "Vault not found or not owned by user." });
    }

    return res.json({ vault: rows[0] });
  } catch (err) {
    console.error("Update vault error:", err);
    return res.status(500).json({ error: "Failed to update vault." });
  }
});

// INDIVIDUAL VAULT PROFILE & CUE-CARD LOGIC
// ----

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB limit
});

const INTERVAL_STAGES = [1, 3, 7, 15, 30];

function uploadBufferToCloudinary(buffer, folder = "vault_questions") {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: "image" },
      (err, result) => {
        if (err) return reject(err);
        resolve(result);
      }
    );
    stream.end(buffer);
  });
}

// ---
// DELETE /api/vaults/:vaultId — delete a user's vault, its questions, and any Cloudinary images
app.delete("/api/vaults/:vaultId", async (req, res) => {
  const vaultId = Number(req.params.vaultId);
  const userId = req.userId;

  if (!Number.isInteger(vaultId) || vaultId <= 0 || !Number.isInteger(userId) || userId <= 0) {
    return res.status(400).json({ error: "Valid vaultId and userId are required." });
  }

  try {
    const vaultRes = await pool.query(
      `SELECT vault_id FROM users_vault WHERE vault_id = $1 AND user_id = $2`,
      [vaultId, userId]
    );

    if (!vaultRes.rows[0]) {
      return res.status(404).json({ error: "Vault not found." });
    }

    // Collect any Cloudinary image URLs from questions in this vault before deleting
    const imgRes = await pool.query(
      `SELECT image_question, image_answer FROM vault_questions WHERE vault_id = $1`,
      [vaultId]
    );

    for (const row of imgRes.rows) {
      const qPublicId = getCloudinaryPublicId(row.image_question);
      const aPublicId = getCloudinaryPublicId(row.image_answer);
      if (qPublicId) await cloudinary.uploader.destroy(qPublicId).catch(() => {});
      if (aPublicId) await cloudinary.uploader.destroy(aPublicId).catch(() => {});
    }

    // Delete child questions first in case foreign key does not cascade, then delete vault
    await pool.query(`DELETE FROM vault_questions WHERE vault_id = $1`, [vaultId]);
    await pool.query(`DELETE FROM users_vault WHERE vault_id = $1 AND user_id = $2`, [
      vaultId,
      userId,
    ]);

    return res.json({ deleted: true, vaultId });
  } catch (err) {
    console.error("Delete vault error:", err);
    return res.status(500).json({ error: "Failed to delete vault." });
  }
});

// !---

// GET /api/vaults/:vaultId/profile
app.get("/api/vaults/:vaultId/profile", async (req, res) => {
  const vaultId = Number(req.params.vaultId);
  const userId = req.userId;
  const sortBy = req.query.sortBy || "days"; // 'days' | 'correct' | 'incorrect'

  if (!Number.isInteger(vaultId) || vaultId <= 0 || !Number.isInteger(userId) || userId <= 0) {
    return res.status(400).json({ error: "Valid vaultId and userId are required." });
  }

  const orderClause =
    sortBy === "correct"
      ? "correct_attempts DESC, created_at ASC"
      : sortBy === "incorrect"
      ? "incorrect_attempts DESC, created_at ASC"
      : "days_old ASC, created_at ASC";

  try {
    const vaultRes = await pool.query(
      `SELECT vault_id, user_id, vault_name, description, vault_color
       FROM users_vault
       WHERE vault_id = $1 AND user_id = $2`,
      [vaultId, userId]
    );

    if (!vaultRes.rows[0]) {
      return res.status(404).json({ error: "Vault not found." });
    }

    const countRes = await pool.query(
      `SELECT COUNT(*)::int AS total_active_questions
       FROM vault_questions
       WHERE vault_id = $1 AND is_archived = false`,
      [vaultId]
    );

    const qRes = await pool.query(
      `SELECT
         question_id,
         vault_id,
         text_question,
         image_question,
         text_answer,
         image_answer,
         question_type,
         difficulty_level,
         correct_attempts,
         incorrect_attempts,
         review_stage,
         last_reviewed_at,
         created_at,
         updated_at,
         FLOOR(EXTRACT(EPOCH FROM (NOW() - created_at)) / 86400)::int AS days_old
       FROM vault_questions
      --  WHERE vault_id = $1
      --    AND is_archived = false
      --    AND FLOOR(EXTRACT(EPOCH FROM (NOW() - created_at)) / 86400)::int IN (1, 3, 7, 15, 30)
      --    AND FLOOR(EXTRACT(EPOCH FROM (NOW() - created_at)) / 86400)::int >= review_stage
      --    AND (last_reviewed_at IS NULL OR last_reviewed_at::date < CURRENT_DATE)
        WHERE vault_id = $1
          AND is_archived = false
          AND COALESCE(last_reviewed_at, created_at)::date + review_stage <= CURRENT_DATE
          ORDER BY ${orderClause}`,
      [vaultId]
    );

    return res.json({
      vault: vaultRes.rows[0],
      totalActiveQuestions: countRes.rows[0].total_active_questions,
      questions: qRes.rows,
    });
  } catch (err) {
    console.error("Vault profile fetch error:", err);
    return res.status(500).json({ error: "Failed to load vault profile." });
  }
});

// POST /api/vaults/:vaultId/questions
app.post(
  "/api/vaults/:vaultId/questions",
  upload.fields([
    { name: "questionImage", maxCount: 1 },
    { name: "answerImage", maxCount: 1 },
  ]),
  async (req, res) => {
    const vaultId = Number(req.params.vaultId);
    const userId = req.userId;
    const textQuestion = (req.body.textQuestion || "").trim();
    const textAnswer = (req.body.textAnswer || "").trim();

    if (!Number.isInteger(vaultId) || vaultId <= 0 || !Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ error: "Valid vaultId and userId are required." });
    }

    const qFile = req.files?.questionImage?.[0];
    const aFile = req.files?.answerImage?.[0];

    if (!textQuestion && !qFile) {
      return res.status(400).json({ error: "Please provide a question text or image." });
    }
    if (!textAnswer && !aFile) {
      return res.status(400).json({ error: "Please provide an answer text or image." });
    }

    try {
      const vaultCheck = await pool.query(
        `SELECT vault_id FROM users_vault WHERE vault_id = $1 AND user_id = $2`,
        [vaultId, userId]
      );
      if (!vaultCheck.rows[0]) {
        return res.status(404).json({ error: "Vault not found." });
      }

      let imageQuestionUrl = null;
      let imageAnswerUrl = null;

      if (qFile) {
        const uploadedQ = await uploadBufferToCloudinary(qFile.buffer, "vault_questions/questions");
        imageQuestionUrl = uploadedQ.secure_url;
      }

      if (aFile) {
        const uploadedA = await uploadBufferToCloudinary(aFile.buffer, "vault_questions/answers");
        imageAnswerUrl = uploadedA.secure_url;
      }

      const questionType = `${imageQuestionUrl ? "image" : "text"}_to_${imageAnswerUrl ? "image" : "text"}`;

      const { rows } = await pool.query(
        `INSERT INTO vault_questions (
           vault_id,
           text_question,
           image_question,
           text_answer,
           image_answer,
           question_type,
           correct_attempts,
           incorrect_attempts,
           review_stage,
           is_archived
         )
         VALUES ($1, $2, $3, $4, $5, $6, 0, 0, 1, false)
         RETURNING *`,
        [
          vaultId,
          textQuestion || null,
          imageQuestionUrl,
          textAnswer || null,
          imageAnswerUrl,
          questionType,
        ]
      );

      return res.status(201).json({ question: rows[0] });
    } catch (err) {
      console.error("Create question error:", err);
      return res.status(500).json({ error: "Failed to create quiz question." });
    }
  }
);

// GET /api/questions/:questionId
app.get("/api/questions/:questionId", async (req, res) => {
  const questionId = Number(req.params.questionId);
  if (!Number.isInteger(questionId) || questionId <= 0) {
    return res.status(400).json({ error: "Valid questionId is required." });
  }

  try {
    if (!(await ownsQuestion(questionId, req.userId))) {
      return res.status(404).json({ error: "Question not found." });
    }
    const { rows } = await pool.query(
      `SELECT
         q.*,
         v.vault_name,
         v.vault_color,
         FLOOR(EXTRACT(EPOCH FROM (NOW() - q.created_at)) / 86400)::int AS days_old
       FROM vault_questions q
       JOIN users_vault v ON v.vault_id = q.vault_id
       WHERE q.question_id = $1`,
      [questionId]
    );

    if (!rows[0]) {
      return res.status(404).json({ error: "Question not found." });
    }

    return res.json({ question: rows[0] });
  } catch (err) {
    console.error("Fetch question error:", err);
    return res.status(500).json({ error: "Failed to load question." });
  }
});

// POST /api/questions/:questionId/review
app.post("/api/questions/:questionId/review", async (req, res) => {
  const questionId = Number(req.params.questionId);
  const { action } = req.body;

  if (!Number.isInteger(questionId) || questionId <= 0 || !["remember", "forgot"].includes(action)) {
    return res
      .status(400)
      .json({ error: "Valid questionId and action ('remember' | 'forgot') are required." });
  }

  try {
    if (!(await ownsQuestion(questionId, req.userId))) {
      return res.status(404).json({ error: "Question not found." });
    }
    // const { rows } = await pool.query(
    //   `SELECT
    //      question_id,
    //      correct_attempts,
    //      incorrect_attempts,
    //      review_stage,
    //      FLOOR(EXTRACT(EPOCH FROM (NOW() - created_at)) / 86400)::int AS days_old
    //    FROM vault_questions
    //    WHERE question_id = $1`,
    //   [questionId]
    // );

    const { rows } = await pool.query(
      `SELECT
        question_id,
        correct_attempts,
        incorrect_attempts,
        review_stage,
        (is_archived = false
          AND COALESCE(last_reviewed_at, created_at)::date + review_stage <= CURRENT_DATE) AS is_due,
        FLOOR(EXTRACT(EPOCH FROM (NOW() - created_at)) / 86400)::int AS days_old
      FROM vault_questions
      WHERE question_id = $1`,
      [questionId]
    );

    const q = rows[0];
    if (!q) {
      return res.status(404).json({ error: "Question not found." });
    }

    if (action === "remember") {
      // Early-review guard: practicing a question that isn't due changes nothing
      if (!q.is_due) {
        return res.json({ archived: false, practiceOnly: true });
      }
      const nextCorrect = (q.correct_attempts || 0) + 1;
      const currentStage = q.review_stage || 1;
      const lastStage = INTERVAL_STAGES[INTERVAL_STAGES.length - 1]; // newly added
      // const shouldArchive = currentStage >= 30 || q.days_old >= 30;
            const shouldArchive = currentStage >= INTERVAL_STAGES[INTERVAL_STAGES.length - 1];

      const idx = INTERVAL_STAGES.indexOf(currentStage);
      const nextStage =
        idx >= 0 && idx < INTERVAL_STAGES.length - 1
          ? INTERVAL_STAGES[idx + 1]
          : lastStage;

      const updated = await pool.query(
        `UPDATE vault_questions
         SET correct_attempts = $1,
             review_stage = $2,
             last_reviewed_at = NOW(),
             is_archived = $3,
             updated_at = NOW()
         WHERE question_id = $4
         RETURNING *`,
        [nextCorrect, nextStage, shouldArchive, questionId]
      );

      return res.json({
        question: updated.rows[0],
        archived: shouldArchive,
      });
    }

    const nextIncorrect = (q.incorrect_attempts || 0) + 1;
    const updated = await pool.query(
      `UPDATE vault_questions
       SET incorrect_attempts = $1,
           created_at = NOW(),
           review_stage = 1,
           last_reviewed_at = NULL,
           is_archived = false,
           updated_at = NOW()
       WHERE question_id = $2
       RETURNING *`,
      [nextIncorrect, questionId]
    );

    return res.json({
      question: updated.rows[0],
      archived: false,
    });
  } catch (err) {
    console.error("Review update error:", err);
    return res.status(500).json({ error: "Failed to update question review." });
  }
});
// ----

// SEE ALL QUESTIONS, EDIT AND DELETE QUESTIONS
// ----
// Helper to extract Cloudinary public_id from a secure_url when deleting/replacing images
function getCloudinaryPublicId(url) {
  if (!url) return null;
  try {
    const cleanUrl = url.split("?")[0];
    const uploadMarker = "/upload/";
    const idx = cleanUrl.indexOf(uploadMarker);
    if (idx === -1) return null;
    let rest = cleanUrl.slice(idx + uploadMarker.length);
    // Strip optional version prefix like v1712345678/
    rest = rest.replace(/^v\d+\//, "");
    // Strip file extension
    return rest.replace(/\.[^/.]+$/, "");
  } catch {
    return null;
  }
}

// GET /api/vaults/:vaultId/questions — all questions in a vault
app.get("/api/vaults/:vaultId/questions", async (req, res) => {
  const vaultId = Number(req.params.vaultId);
  const userId = req.userId;

  if (!Number.isInteger(vaultId) || vaultId <= 0 || !Number.isInteger(userId) || userId <= 0) {
    return res.status(400).json({ error: "Valid vaultId and userId are required." });
  }

  try {
    const vaultRes = await pool.query(
      `SELECT vault_id, user_id, vault_name, description, vault_color
       FROM users_vault
       WHERE vault_id = $1 AND user_id = $2`,
      [vaultId, userId]
    );

    if (!vaultRes.rows[0]) {
      return res.status(404).json({ error: "Vault not found." });
    }

    const { rows } = await pool.query(
      `SELECT
         question_id,
         vault_id,
         text_question,
         image_question,
         text_answer,
         image_answer,
         question_type,
         difficulty_level,
         correct_attempts,
         incorrect_attempts,
         review_stage,
         last_reviewed_at,
         is_archived,
         created_at,
         updated_at,
         FLOOR(EXTRACT(EPOCH FROM (NOW() - created_at)) / 86400)::int AS days_old
       FROM vault_questions
       WHERE vault_id = $1
       ORDER BY created_at DESC, question_id DESC`,
      [vaultId]
    );

    return res.json({
      vault: vaultRes.rows[0],
      questions: rows,
    });
  } catch (err) {
    console.error("Fetch all vault questions error:", err);
    return res.status(500).json({ error: "Failed to load all questions." });
  }
});

// PUT /api/questions/:questionId — edit question/answer text and/or images
app.put(
  "/api/questions/:questionId",
  upload.fields([
    { name: "questionImage", maxCount: 1 },
    { name: "answerImage", maxCount: 1 },
  ]),
  async (req, res) => {
    const questionId = Number(req.params.questionId);
    const textQuestion = (req.body.textQuestion || "").trim();
    const textAnswer = (req.body.textAnswer || "").trim();
    const removeQuestionImage = req.body.removeQuestionImage === "true";
    const removeAnswerImage = req.body.removeAnswerImage === "true";

    if (!Number.isInteger(questionId) || questionId <= 0) {
      return res.status(400).json({ error: "Valid questionId is required." });
    }

    try {
      if (!(await ownsQuestion(questionId, req.userId))) {
        return res.status(404).json({ error: "Question not found." });
      }
      const existingRes = await pool.query(
        `SELECT * FROM vault_questions WHERE question_id = $1`,
        [questionId]
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        return res.status(404).json({ error: "Question not found." });
      }

      let nextQuestionImage = existing.image_question;
      let nextAnswerImage = existing.image_answer;

      const qFile = req.files?.questionImage?.[0];
      const aFile = req.files?.answerImage?.[0];

      if (qFile) {
        const oldId = getCloudinaryPublicId(existing.image_question);
        if (oldId) await cloudinary.uploader.destroy(oldId).catch(() => {});
        const uploadedQ = await uploadBufferToCloudinary(qFile.buffer, "vault_questions/questions");
        nextQuestionImage = uploadedQ.secure_url;
      } else if (removeQuestionImage) {
        const oldId = getCloudinaryPublicId(existing.image_question);
        if (oldId) await cloudinary.uploader.destroy(oldId).catch(() => {});
        nextQuestionImage = null;
      }

      if (aFile) {
        const oldId = getCloudinaryPublicId(existing.image_answer);
        if (oldId) await cloudinary.uploader.destroy(oldId).catch(() => {});
        const uploadedA = await uploadBufferToCloudinary(aFile.buffer, "vault_questions/answers");
        nextAnswerImage = uploadedA.secure_url;
      } else if (removeAnswerImage) {
        const oldId = getCloudinaryPublicId(existing.image_answer);
        if (oldId) await cloudinary.uploader.destroy(oldId).catch(() => {});
        nextAnswerImage = null;
      }

      if (!textQuestion && !nextQuestionImage) {
        return res.status(400).json({ error: "Question must have text or an image." });
      }
      if (!textAnswer && !nextAnswerImage) {
        return res.status(400).json({ error: "Answer must have text or an image." });
      }

      const nextType = `${nextQuestionImage ? "image" : "text"}_to_${
        nextAnswerImage ? "image" : "text"
      }`;

      const { rows } = await pool.query(
        `UPDATE vault_questions
         SET text_question = $1,
             image_question = $2,
             text_answer = $3,
             image_answer = $4,
             question_type = $5,
             updated_at = NOW()
         WHERE question_id = $6
         RETURNING *`,
        [
          textQuestion || null,
          nextQuestionImage,
          textAnswer || null,
          nextAnswerImage,
          nextType,
          questionId,
        ]
      );

      return res.json({ question: rows[0] });
    } catch (err) {
      console.error("Update question error:", err);
      return res.status(500).json({ error: "Failed to update question." });
    }
  }
);

// DELETE /api/questions/:questionId — delete a question and its Cloudinary images
app.delete("/api/questions/:questionId", async (req, res) => {
  const questionId = Number(req.params.questionId);
  if (!Number.isInteger(questionId) || questionId <= 0) {
    return res.status(400).json({ error: "Valid questionId is required." });
  }

  try {
    const existingRes = await pool.query(
      `SELECT question_id, image_question, image_answer
       FROM vault_questions
       WHERE question_id = $1`,
      [questionId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      return res.status(404).json({ error: "Question not found." });
    }

    const qPublicId = getCloudinaryPublicId(existing.image_question);
    const aPublicId = getCloudinaryPublicId(existing.image_answer);
    if (qPublicId) await cloudinary.uploader.destroy(qPublicId).catch(() => {});
    if (aPublicId) await cloudinary.uploader.destroy(aPublicId).catch(() => {});

    await pool.query(`DELETE FROM vault_questions WHERE question_id = $1`, [questionId]);

    return res.json({ deleted: true, questionId });
  } catch (err) {
    console.error("Delete question error:", err);
    return res.status(500).json({ error: "Failed to delete question." });
  }
});
// !----

app.listen(PORT, () => {
  console.log(`Express server running on http://localhost:${PORT}`);
});