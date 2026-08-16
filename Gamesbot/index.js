require("dotenv").config();

const TelegramBot = require("node-telegram-bot-api");
const fs = require("fs");
const http = require("http");

const token = process.env.BOT_TOKEN;

if (!token) {
    console.log("❌ BOT_TOKEN belum diisi di file .env");
    process.exit(1);
}

const bot = new TelegramBot(token, {
    polling: true
});

// ==============================
// DAFTARKAN COMMAND BOT
// ==============================

bot.setMyCommands([
    {
        command: "start",
        description: "Memulai bot"
    },
    {
        command: "tebak",
        description: "Mulai permainan tebak kata"
    },
    {
        command: "score",
        description: "Lihat skor kamu"
    },
    {
        command: "rank",
        description: "Lihat ranking pemain"
    },
    {
        command: "stop",
        description: "Hentikan permainan"
    }
]).then(() => {
    console.log("✅ Command bot berhasil didaftarkan.");
}).catch((error) => {
    console.log("❌ Gagal mendaftarkan command:");
    console.error(error);
});

// ==============================
// LOAD QUESTIONS
// ==============================

let questions;

try {
    questions = JSON.parse(
        fs.readFileSync("./questions.json", "utf8")
    );

    console.log(`✅ ${questions.length} soal berhasil dimuat.`);
} catch (error) {
    console.log("❌ Gagal membaca questions.json");
    console.error(error);
    process.exit(1);
}

// ==============================
// DATA GAME
// ==============================

// Game aktif berdasarkan chat
const games = new Map();

// Score pemain
const scores = new Map();

// ==============================
// FUNGSI BANTUAN
// ==============================

function normalizeAnswer(text) {
    return text
        .toLowerCase()
        .trim()
        .replace(/[^\p{L}\p{N}\s]/gu, "")
        .replace(/\s+/g, " ");
}

function getRandomQuestion() {
    const index = Math.floor(Math.random() * questions.length);
    return questions[index];
}

function getScore(userId) {
    const player = scores.get(userId);

    if (!player) {
        return 0;
    }

    return player.score;
}

function addScore(user, points) {

    const userId = user.id;

    const currentPlayer = scores.get(userId);

    if (currentPlayer) {

        currentPlayer.score += points;

        // Update data pemain
        currentPlayer.firstName = user.first_name || "";
        currentPlayer.lastName = user.last_name || "";
        currentPlayer.username = user.username || "";

    } else {

        scores.set(userId, {
            firstName: user.first_name || "",
            lastName: user.last_name || "",
            username: user.username || "",
            score: points
        });

    }
}
// ==============================
// START BOT
// ==============================

bot.onText(/\/start/, (msg) => {

    const chatId = msg.chat.id;

    bot.sendMessage(
        chatId,
        `🎮 *TEBAK KATA BOT*

Selamat datang!

Gunakan:

/tebak - Mulai permainan
/score - Lihat skor kamu
/rank - Lihat ranking
/stop - Hentikan permainan

💡 Jawab langsung dengan mengirimkan kata di chat.

Semoga beruntung! 🔥`,
        {
            parse_mode: "Markdown"
        }
    );
});

// ==============================
// MULAI GAME
// ==============================

bot.onText(/\/tebak/, (msg) => {

    const chatId = msg.chat.id;

    // Jangan membuat game baru jika masih ada game aktif
    if (games.has(chatId)) {

        bot.sendMessage(
            chatId,
            "⚠️ Masih ada soal yang sedang dimainkan!"
        );

        return;
    }

    startQuestion(chatId);
});

// ==============================
// FUNGSI MULAI SOAL
// ==============================

function startQuestion(chatId) {

    const question = getRandomQuestion();

    const game = {
        question: question,
        answered: false,
        timer: null
    };

    games.set(chatId, game);

    bot.sendMessage(
        chatId,
        `❓ ${question.question}


⏱️ Waktu: 30 detik

👉 Kirim jawabanmu!`,
        {
            parse_mode: "Markdown"
        }
    );

    // TIMER 30 DETIK

    game.timer = setTimeout(() => {

        const currentGame = games.get(chatId);

        if (!currentGame || currentGame.answered) {
            return;
        }

        currentGame.answered = true;

        bot.sendMessage(
            chatId,
            `⏰ *WAKTU HABIS!*

Jawaban yang benar:

✅ *${question.answers[0]}*`,
            {
                parse_mode: "Markdown"
            }
        );

        games.delete(chatId);

    }, 30000);
}

// ==============================
// CEK JAWABAN
// ==============================

bot.on("message", (msg) => {

    const chatId = msg.chat.id;

    // Abaikan command
    if (!msg.text || msg.text.startsWith("/")) {
        return;
    }

    // Tidak ada game
    if (!games.has(chatId)) {
        return;
    }

    const game = games.get(chatId);

    // Sudah ada yang menjawab
    if (game.answered) {
        return;
    }

    const userAnswer = normalizeAnswer(msg.text);

    const correctAnswers = game.question.answers.map(
        answer => normalizeAnswer(answer)
    );

    // ==============================
    // JAWABAN BENAR
    // ==============================

    if (correctAnswers.includes(userAnswer)) {

        game.answered = true;

        clearTimeout(game.timer);

        const userId = msg.from.id;

        const username =
            msg.from.username
                ? `@${msg.from.username}`
                : msg.from.first_name;

       addScore(
    msg.from,
    game.question.points
);

        const totalScore = getScore(userId);

        bot.sendMessage(
            chatId,
            `🎉 *BENAR!* + ${game.question.points} poin


✅ Jawaban: *${game.question.answers[0]}*

Soal berikutnya dalam 3 detik...`,
            {
                parse_mode: "Markdown",
                reply_to_message_id: msg.message_id
            }
        );

        games.delete(chatId);

        setTimeout(() => {

            startQuestion(chatId);

        }, 3000);

    } else {

    // ==============================
    // JAWABAN SALAH
    // ==============================

    bot.sendMessage(
        chatId,
        `❌ *Jawaban salah!*
Coba lagi! 🔥`,
        {
            parse_mode: "Markdown",
            reply_to_message_id: msg.message_id
        }
    );
}
});

// ==============================
// CEK SCORE
// ==============================

bot.onText(/\/score/, (msg) => {

    const userId = msg.from.id;

    const score = getScore(userId);

    bot.sendMessage(
        msg.chat.id,
        `🏆 *SKOR KAMU*

👤 ${msg.from.first_name}

💰 ${score} poin`,
        {
            parse_mode: "Markdown"
        }
    );
});

// ==============================
// RANKING
// ==============================

bot.onText(/\/rank/, (msg) => {

    if (scores.size === 0) {

        bot.sendMessage(
            msg.chat.id,
            "📊 Belum ada pemain yang memiliki skor."
        );

        return;
    }

    const ranking = [...scores.entries()]
        .sort((a, b) => b[1].score - a[1].score)
        .slice(0, 10);

    let text = "🏆 *TOP 10 RANKING*\n\n";

    ranking.forEach((player, index) => {

        const data = player[1];

const name = data.firstName || "Tanpa Nama";

        // Emoji ranking
        let medal = `${index + 1}.`;

        if (index === 0) medal = "🥇";
        if (index === 1) medal = "🥈";
        if (index === 2) medal = "🥉";

        text += `${medal} 👤 ${name} — *${data.score} poin*\n`;

    });

    bot.sendMessage(
        msg.chat.id,
        text,
        {
            parse_mode: "Markdown"
        }
    );
});
// ==============================
// STOP GAME
// ==============================

bot.onText(/\/stop/, (msg) => {

    const chatId = msg.chat.id;

    const game = games.get(chatId);

    if (!game) {

        bot.sendMessage(
            chatId,
            "⚠️ Tidak ada permainan yang sedang berjalan."
        );

        return;
    }

    clearTimeout(game.timer);

    games.delete(chatId);

    bot.sendMessage(
        chatId,
        "🛑 Permainan dihentikan."
    );
});

// ==============================
// BOT ONLINE
// ==============================

bot.getMe().then((botInfo) => {

    console.log("=================================");
    console.log("🤖 BOT ONLINE");
    console.log(`Username: @${botInfo.username}`);
    console.log(`Jumlah soal: ${questions.length}`);
    console.log("=================================");

});

// ==============================
// RAILWAY SERVER
// ==============================

const PORT = process.env.PORT || 3000;

const server = http.createServer((req, res) => {
    res.writeHead(200, {
        "Content-Type": "text/plain"
    });

    res.end("Telegram Bot is running!");
});

server.listen(PORT, "0.0.0.0", () => {
    console.log(`🌐 Server berjalan di port ${PORT}`);
});