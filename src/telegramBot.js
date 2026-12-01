const fs = require('fs');
const path = require('path');
const { Telegraf, Markup } = require('telegraf');
const { generateDailyQuiz } = require('./dailyPdfGenerator');
const { generateModernDailyPdf } = require('./modernPdfGenerator');
const { generateMonthlyQuiz } = require('./monthlyPdfGenerator');
const { convertDocxToPdf } = require('./docxToPdf');
const { listGeneratedFiles, parseDateFromFilename } = require('./quizParser');

const ROOT_DIR = path.join(__dirname, '..');
const UPLOAD_DAILY_DIR = path.join(ROOT_DIR, 'Uploaded Documents', 'Daily');
const TELEGRAM_MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // Telegram Bot API getFile limit (20 MB)
const TELEGRAM_MAX_SEND_BYTES = 50 * 1024 * 1024;   // Telegram Bot API sendDocument limit (50 MB)

let botInstance = null;
let isPollingMode = false;
let nextRefId = 1;
const fileRefMap = new Map(); // shortId -> absolute filePath (Telegram callback_data max 64 bytes)

// Sequential queue to prevent concurrent Word COM / Puppeteer collisions
let jobQueue = Promise.resolve();

function enqueueJob(taskFn) {
  const run = jobQueue.then(() => taskFn());
  jobQueue = run.catch(() => {});
  return run;
}

function registerFileRef(filePath) {
  const id = String(nextRefId++);
  fileRefMap.set(id, filePath);
  if (fileRefMap.size > 500) {
    const oldestKey = fileRefMap.keys().next().value;
    fileRefMap.delete(oldestKey);
  }
  return id;
}

function getAllowedUsers() {
  const raw = (process.env.TELEGRAM_ALLOWED_USERS || '').trim();
  if (!raw) return null;
  const ids = raw
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  return ids.length > 0 ? new Set(ids) : null;
}

function sanitizeFileName(name) {
  return path.basename(name).replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
}

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function createThrottledUpdater(ctx, chatId, messageId, intervalMs = 2500) {
  let lastSentAt = 0;
  let lastText = '';
  let pendingText = null;
  let timer = null;

  const flush = async () => {
    if (!pendingText || pendingText === lastText) return;
    const textToSend = pendingText;
    pendingText = null;
    lastSentAt = Date.now();
    lastText = textToSend;
    try {
      await ctx.telegram.editMessageText(chatId, messageId, undefined, textToSend);
    } catch {
      // Ignore Telegram "message is not modified" or transient edit errors
    }
  };

  return {
    update(text) {
      pendingText = text;
      const elapsed = Date.now() - lastSentAt;
      if (elapsed >= intervalMs) {
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        flush();
      } else if (!timer) {
        timer = setTimeout(() => {
          timer = null;
          flush();
        }, intervalMs - elapsed);
      }
    },
    async finish(finalText) {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      pendingText = null;
      if (finalText && finalText !== lastText) {
        lastText = finalText;
        try {
          await ctx.telegram.editMessageText(chatId, messageId, undefined, finalText);
        } catch {}
      }
    }
  };
}

async function sendFileToChat(ctx, filePath, caption) {
  if (!fs.existsSync(filePath)) return false;
  const stat = fs.statSync(filePath);
  if (stat.size === 0) return false;
  if (stat.size > TELEGRAM_MAX_SEND_BYTES) {
    await ctx.reply(
      `⚠️ ${path.basename(filePath)} is ${formatBytes(stat.size)}, which exceeds Telegram's 50 MB bot limit.`
    );
    return false;
  }
  await ctx.replyWithDocument(
    { source: filePath, filename: path.basename(filePath) },
    caption ? { caption } : undefined
  );
  return true;
}

async function handleGeneration(ctx, mode, sourcePath) {
  const fileName = path.basename(sourcePath);
  const statusMsg = await ctx.reply(`⏳ Queued (${mode}): ${fileName}...`);
  const updater = createThrottledUpdater(ctx, ctx.chat.id, statusMsg.message_id);

  await enqueueJob(async () => {
    try {
      updater.update(`🚀 Generating (${mode}) for ${fileName}...`);

      const onProgress = (event) => {
        const msg = typeof event === 'string' ? event : (event?.message || '');
        if (msg) {
          updater.update(`⚙️ ${mode} — ${fileName}\n${msg.slice(0, 300)}`);
        }
      };

      const filesToSend = [];

      if (mode === 'Modern Daily PDF') {
        const pdfPath = await generateModernDailyPdf(sourcePath, onProgress);
        if (pdfPath && fs.existsSync(pdfPath)) filesToSend.push(pdfPath);
        const docxPath = pdfPath ? pdfPath.replace(/\.pdf$/i, '.docx') : null;
        if (docxPath && fs.existsSync(docxPath)) filesToSend.push(docxPath);
      } else if (mode === 'Daily DOCX + PDF') {
        const generated = await generateDailyQuiz(sourcePath, onProgress);
        const docxFiles = (generated || []).filter(f => typeof f === 'string' && f.endsWith('.docx'));
        for (const docxPath of docxFiles) {
          filesToSend.push(docxPath);
          updater.update(`⏳ Converting ${path.basename(docxPath)} to PDF...`);
          try {
            const pdfPath = await convertDocxToPdf(docxPath, docxPath.replace(/\.docx$/i, '.pdf'));
            if (pdfPath && fs.existsSync(pdfPath)) filesToSend.push(pdfPath);
          } catch (pdfErr) {
            await ctx.reply(`⚠️ PDF conversion failed for ${path.basename(docxPath)}: ${pdfErr.message}`);
          }
        }
      } else if (mode === 'Monthly Topic-Wise') {
        const parsed = parseDateFromFilename(fileName);
        const monthLabel = parsed?.monthLabel || new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' });
        const generated = await generateMonthlyQuiz(sourcePath, monthLabel, onProgress, { includeCount: true });
        const docxFiles = (generated || []).filter(f => typeof f === 'string' && f.endsWith('.docx'));
        for (const docxPath of docxFiles) {
          filesToSend.push(docxPath);
          updater.update(`⏳ Converting ${path.basename(docxPath)} to PDF...`);
          try {
            const pdfPath = await convertDocxToPdf(docxPath, docxPath.replace(/\.docx$/i, '.pdf'));
            if (pdfPath && fs.existsSync(pdfPath)) filesToSend.push(pdfPath);
          } catch (pdfErr) {
            await ctx.reply(`⚠️ PDF conversion failed for ${path.basename(docxPath)}: ${pdfErr.message}`);
          }
        }
      }

      if (filesToSend.length === 0) {
        await updater.finish(`⚠️ Generation finished for ${fileName}, but no output files were produced.`);
        return;
      }

      await updater.finish(`✅ ${mode} complete! Sending ${filesToSend.length} file(s)...`);

      for (const outPath of filesToSend) {
        await sendFileToChat(ctx, outPath);
      }
    } catch (err) {
      await updater.finish(`❌ Generation failed for ${fileName}:\n${err.message}`);
    }
  });
}

function startTelegramBot(onLog = console.log, expressApp = null) {
  require('dotenv').config({ path: path.join(ROOT_DIR, '.env') });

  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!token) {
    onLog('ℹ️ TELEGRAM_BOT_TOKEN not set — Telegram bot disabled.');
    return null;
  }

  if (botInstance) {
    return botInstance;
  }

  const bot = new Telegraf(token);
  const allowedUsers = getAllowedUsers();

  // Optional user allowlist middleware
  bot.use(async (ctx, next) => {
    if (allowedUsers && ctx.from && !allowedUsers.has(String(ctx.from.id))) {
      await ctx.reply(
        `⛔ Unauthorized. Your Telegram User ID is: ${ctx.from.id}\nAsk the admin to add it to TELEGRAM_ALLOWED_USERS.`
      );
      return;
    }
    return next();
  });

  bot.start((ctx) => {
    return ctx.reply(
      `👋 Welcome to *LMS PDF Automation Bot*!\n\n` +
      `📤 *Upload & Generate:* Send me any \`.docx\` quiz document and choose:\n` +
      `• *Modern Daily PDF*\n` +
      `• *Daily DOCX + PDF*\n` +
      `• *Monthly Topic-Wise*\n\n` +
      `📥 *Commands:*\n` +
      `/files — Browse & download recently generated files\n` +
      `/id — Show your Telegram User ID\n` +
      `/help — Show this help message`,
      { parse_mode: 'Markdown' }
    );
  });

  bot.help((ctx) => {
    return ctx.reply(
      `📌 *How to use this bot:*\n` +
      `1. Send a \`.docx\` file directly in this chat.\n` +
      `2. Tap one of the generation buttons.\n` +
      `3. Download the generated PDF/DOCX right here!\n\n` +
      `Use /files anytime to download previously generated documents.`,
      { parse_mode: 'Markdown' }
    );
  });

  bot.command('id', (ctx) => {
    return ctx.reply(`🆔 Your Telegram User ID: \`${ctx.from?.id}\``, { parse_mode: 'Markdown' });
  });

  bot.command('files', async (ctx) => {
    try {
      const generated = listGeneratedFiles();
      const combined = [
        ...(generated.daily || []),
        ...(generated.monthly || []),
        ...(generated.parsed || [])
      ].sort((a, b) => (b.mtimeMs || 0) - (a.mtimeMs || 0));

      const recent = combined.slice(0, 8);
      if (recent.length === 0) {
        return ctx.reply('📂 No generated files found yet. Send a `.docx` file to get started!');
      }

      const buttons = [];
      for (const item of recent) {
        if (item.pdfPath && fs.existsSync(item.pdfPath)) {
          const pdfId = registerFileRef(item.pdfPath);
          buttons.push([Markup.button.callback(`📕 PDF: ${item.name.replace(/\.docx$/i, '.pdf')}`.slice(0, 60), `dl:${pdfId}`)]);
        }
        if (item.path && fs.existsSync(item.path)) {
          const docxId = registerFileRef(item.path);
          buttons.push([Markup.button.callback(`📘 DOCX: ${item.name}`.slice(0, 60), `dl:${docxId}`)]);
        }
      }

      return ctx.reply(
        `📂 *Recently Generated Files* (tap to download):`,
        {
          parse_mode: 'Markdown',
          ...Markup.inlineKeyboard(buttons.slice(0, 12))
        }
      );
    } catch (err) {
      return ctx.reply(`❌ Failed to list files: ${err.message}`);
    }
  });

  bot.on('document', async (ctx) => {
    const doc = ctx.message.document;
    const rawName = doc.file_name || 'document.docx';

    if (!rawName.toLowerCase().endsWith('.docx') || rawName.startsWith('~$')) {
      return ctx.reply('⚠️ Please send a valid `.docx` file.');
    }

    if (doc.file_size && doc.file_size > TELEGRAM_MAX_UPLOAD_BYTES) {
      return ctx.reply(
        `⚠️ File is ${formatBytes(doc.file_size)}. Telegram bots can only download files up to 20 MB.`
      );
    }

    const statusMsg = await ctx.reply(`📥 Downloading ${rawName}...`);

    try {
      fs.mkdirSync(UPLOAD_DAILY_DIR, { recursive: true });
      const safeName = sanitizeFileName(rawName);
      const destPath = path.join(UPLOAD_DAILY_DIR, safeName);

      const fileLink = await ctx.telegram.getFileLink(doc.file_id);
      const response = await fetch(fileLink.href);
      if (!response.ok) {
        throw new Error(`Telegram download failed with HTTP ${response.status}`);
      }
      const buffer = Buffer.from(await response.arrayBuffer());
      fs.writeFileSync(destPath, buffer);

      onLog(`📥 [Telegram] Uploaded ${safeName} (${formatBytes(buffer.length)}) from user ${ctx.from?.id}`);

      const refId = registerFileRef(destPath);
      const parsed = parseDateFromFilename(safeName);
      const dateNote = parsed ? `\n📅 Detected Date: *${parsed.displayDate}*` : '';

      await ctx.telegram.editMessageText(
        ctx.chat.id,
        statusMsg.message_id,
        undefined,
        `✅ Uploaded: *${safeName}* (${formatBytes(buffer.length)})${dateNote}\n\nChoose what to generate:`,
        {
          parse_mode: 'Markdown',
          ...Markup.inlineKeyboard([
            [Markup.button.callback('✨ Modern Daily PDF', `gen:modern:${refId}`)],
            [Markup.button.callback('📄 Daily DOCX + PDF', `gen:daily:${refId}`)],
            [Markup.button.callback('📅 Monthly Topic-Wise', `gen:monthly:${refId}`)]
          ])
        }
      );
    } catch (err) {
      await ctx.telegram.editMessageText(
        ctx.chat.id,
        statusMsg.message_id,
        undefined,
        `❌ Failed to download ${rawName}: ${err.message}`
      ).catch(() => {});
    }
  });

  bot.on('callback_query', async (ctx) => {
    const data = ctx.callbackQuery?.data || '';
    await ctx.answerCbQuery().catch(() => {});

    if (data.startsWith('dl:')) {
      const refId = data.slice(3);
      const filePath = fileRefMap.get(refId);
      if (!filePath || !fs.existsSync(filePath)) {
        return ctx.reply('⚠️ File reference expired or file no longer exists. Run /files again.');
      }
      await ctx.reply(`📤 Sending ${path.basename(filePath)}...`);
      await sendFileToChat(ctx, filePath);
      return;
    }

    if (data.startsWith('gen:')) {
      const parts = data.split(':');
      const action = parts[1];
      const refId = parts[2];
      const sourcePath = fileRefMap.get(refId);

      if (!sourcePath || !fs.existsSync(sourcePath)) {
        return ctx.reply('⚠️ Source file reference expired or not found. Please re-upload the `.docx` file.');
      }

      if (action === 'modern') {
        return handleGeneration(ctx, 'Modern Daily PDF', sourcePath);
      }
      if (action === 'daily') {
        return handleGeneration(ctx, 'Daily DOCX + PDF', sourcePath);
      }
      if (action === 'monthly') {
        return handleGeneration(ctx, 'Monthly Topic-Wise', sourcePath);
      }
    }
  });

  bot.catch((err) => {
    onLog(`❌ [Telegram Bot Error] ${err.message}`);
  });

  const baseWebhookUrl = (process.env.TELEGRAM_WEBHOOK_URL || process.env.RENDER_EXTERNAL_URL || '')
    .trim()
    .replace(/\/+$/, '');

  if (baseWebhookUrl && expressApp) {
    const webhookPath = '/telegram-webhook';
    const fullWebhookUrl = `${baseWebhookUrl}${webhookPath}`;

    expressApp.post(webhookPath, async (req, res) => {
      try {
        await bot.handleUpdate(req.body, res);
      } catch (err) {
        onLog(`❌ [Telegram Webhook Error] ${err.message}`);
        if (!res.headersSent) res.sendStatus(500);
      }
    });

    bot.telegram.setWebhook(fullWebhookUrl)
      .then(() => {
        onLog(`🤖 Telegram Bot webhook set: ${fullWebhookUrl}`);
      })
      .catch((err) => {
        onLog(`❌ Failed to set Telegram webhook: ${err.message}`);
      });
    isPollingMode = false;
  } else {
    bot.launch()
      .then(() => {
        isPollingMode = true;
        onLog('🤖 Telegram Bot is running (long polling).');
      })
      .catch((err) => {
        onLog(`❌ Failed to launch Telegram Bot: ${err.message}`);
      });
  }

  botInstance = bot;
  return bot;
}

function stopTelegramBot(signal = 'SIGTERM') {
  if (botInstance) {
    if (isPollingMode) {
      try {
        botInstance.stop(signal);
      } catch {}
    }
    botInstance = null;
    isPollingMode = false;
  }
}

module.exports = { startTelegramBot, stopTelegramBot };
