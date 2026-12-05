const express = require('express');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID;

app.disable('x-powered-by');
app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Small in-memory rate limit to reduce accidental spam.
const hits = new Map();
app.use('/api/', (req, res, next) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < 60_000);
  if (recent.length >= 8) return res.status(429).json({ error: 'طلبات كثيرة، حاول بعد دقيقة.' });
  recent.push(now); hits.set(ip, recent); next();
});

app.post('/api/order', async (req, res) => {
  if (!BOT_TOKEN || !ADMIN_CHAT_ID) {
    return res.status(503).json({ error: 'إعدادات البوت غير مكتملة على الخادم.' });
  }
  const { name, phone, network, amount } = req.body || {};
  const allowedNetworks = ['فودافون', 'أورنج', 'اتصالات', 'وي'];
  const allowedAmounts = ['10', '20', '50', '100'];
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80 ||
      typeof phone !== 'string' || !/^01[0125][0-9]{8}$/.test(phone) ||
      !allowedNetworks.includes(network) || !allowedAmounts.includes(String(amount))) {
    return res.status(400).json({ error: 'راجع بيانات الطلب وحاول مرة أخرى.' });
  }

  const safeName = name.trim().replace(/[<>]/g, '');
  const message = [
    '📥 طلب شحن جديد - وصلة',
    `👤 الاسم: ${safeName}`,
    `📱 الرقم: ${phone}`,
    `🏢 الشبكة: ${network}`,
    `💳 قيمة الشحن: ${amount} جنيه`,
    `🕒 الوقت: ${new Date().toLocaleString('ar-EG', { timeZone: 'Africa/Cairo' })}`
  ].join('\n');

  try {
    const tg = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: ADMIN_CHAT_ID, text: message })
    });
    const result = await tg.json();
    if (!tg.ok || !result.ok) {
      console.error('Telegram API error:', result.description || tg.status);
      return res.status(502).json({ error: 'تعذر إرسال الطلب إلى البوت حاليًا.' });
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error('Telegram request failed:', err.message);
    return res.status(502).json({ error: 'تعذر الاتصال بخدمة الطلبات.' });
  }
});

app.get('/health', (_req, res) => res.json({ ok: true }));
app.listen(PORT, () => console.log(`Wasla server listening on port ${PORT}`));
