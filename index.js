// Impor paket yang diperlukan
import { GoogleGenerativeAI } from "@google/generative-ai";
import "dotenv/config"; // Untuk memuat variabel lingkungan dari file .env
import express from "express";
import multer from "multer";
import cors from "cors";

// --- Konfigurasi ---
const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL_TEXT = "gemini-1.5-flash-latest";
const GEMINI_MODEL_VISION = "gemini-1.5-flash-latest"; // Model vision untuk pemrosesan gambar dan dokumen

// --- Inisialisasi ---
const app = express();
// Konfigurasi multer untuk penyimpanan file di memori
const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

// Periksa Kunci API
if (!GEMINI_API_KEY) {
  throw new Error("GEMINI_API_KEY tidak terdefinisi di variabel lingkungan.");
}
const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);

// --- Middleware ---
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// --- Fungsi Bantuan ---
/**
 * Mengekstrak konten teks dari respons API Gemini.
 * @param {object} apiResponse - Objek respons dari generateContent.
 * @returns {string} Teks yang dihasilkan.
 */
function extractText(apiResponse) {
  try {
    return apiResponse.response.candidates[0].content.parts[0].text;
  } catch (e) {
    console.error("Gagal mengekstrak teks dari respons:", e);
    return "Tidak dapat mem-parsing respons.";
  }
}

/**
 * Menangani pembuatan konten dari file yang diunggah dan sebuah prompt secara generik.
 * @param {object} req - Objek request Express.
 * @param {object} res - Objek response Express.
 * @param {string} [defaultPrompt] - Prompt default yang akan digunakan jika tidak ada yang disediakan.
 */
const handleFileGeneration = async (req, res, defaultPrompt = "") => {
  if (!req.file) {
    return res.status(400).json({ error: "Tidak ada file yang diunggah." });
  }

  try {
    const prompt = req.body.prompt || defaultPrompt;
    if (!prompt) {
      return res
        .status(400)
        .json({ error: "Field 'prompt' diperlukan untuk permintaan ini." });
    }

    const model = genAI.getGenerativeModel({ model: GEMINI_MODEL_VISION });

    const filePart = {
      inlineData: {
        data: req.file.buffer.toString("base64"),
        mimeType: req.file.mimetype,
      },
    };

    const result = await model.generateContent([prompt, filePart]);
    const text = extractText(result);

    res.status(200).json({ result: text });
  } catch (err) {
    console.error("Error selama pemrosesan file:", err.message);
    res.status(500).json({ error: err.message });
  }
};

// --- Penangan Rute ---

/**
 * @route   POST /chat
 * @desc    Hasilkan konten dari prompt teks.
 * @access  Publik
 * @body    { prompt: string }
 */
app.post("/chat", async (req, res) => {
  if (!req.body || !req.body.prompt) {
    return res
      .status(400)
      .json({ error: "Badan permintaan harus berisi field 'prompt'." });
  }

  const { prompt } = req.body;

  try {
    const model = genAI.getGenerativeModel({ model: GEMINI_MODEL_TEXT });
    const result = await model.generateContent(prompt);
    const text = extractText(result);

    res.status(200).json({ result: text });
  } catch (e) {
    console.error("Error pada endpoint chat:", e);
    res.status(500).json({ error: e.message });
  }
});

/**
 * @route   POST /generate-from-image
 * @desc    Hasilkan konten dari gambar dan prompt teks.
 * @access  Publik
 * @form    { prompt: string, image: file }
 */
app.post("/generate-from-image", upload.single("image"), async (req, res) => {
  // Panggil handler generik, prompt wajib untuk rute ini
  await handleFileGeneration(req, res);
});

/**
 * @route   POST /generate-from-document
 * @desc    Hasilkan konten dari dokumen dan prompt teks.
 * @access  Publik
 * @form    { prompt?: string, document: file }
 */
app.post(
  "/generate-from-document",
  upload.single("document"),
  async (req, res) => {
    // Panggil handler generik dengan prompt default
    await handleFileGeneration(req, res, "Ringkas dokumen berikut:");
  }
);

// --- Memulai Server ---
app.listen(PORT, () => {
  console.log(`Server berjalan di http://localhost:${PORT}`);
});