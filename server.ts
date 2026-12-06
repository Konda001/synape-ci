import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import nodemailer from 'nodemailer';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, 'utf8');
      return JSON.parse(raw) as FirebaseAppletConfig;
    }
  } catch (err) {
    console.error('Failed to read firebase-applet-config.json:', err);
  }
  return {};
}

const firebaseConfig = loadFirebaseConfig();
const firebaseProjectId = (firebaseConfig.projectId || '').trim();
const isValidProjectId = Boolean(firebaseProjectId && firebaseProjectId !== 'remixed-project-id');

const adminApp = isValidProjectId
  ? getApps().length > 0
    ? getApp()
    : initializeApp({ projectId: firebaseProjectId })
  : null;

type NotificationEventType =
  | 'demande'
  | 'validation'
  | 'production'
  | 'prete'
  | 'remise'
  | 'rejetee';

interface CardRequestNotificationBody {
  eventType?: unknown;
  requestId?: unknown;
  memberName?: unknown;
  memberEmail?: unknown;
  memberPhone?: unknown;
  requestType?: unknown;
  requestTypeLabel?: unknown;
  matricule?: unknown;
  region?: unknown;
  section?: unknown;
  notes?: unknown;
  unionName?: unknown;
}

function normalizeEventType(value: unknown): NotificationEventType {
  if (typeof value !== 'string') return 'demande';
  const normalized = value.trim().toLowerCase();
  if (
    normalized === 'validation' ||
    normalized === 'production' ||
    normalized === 'prete' ||
    normalized === 'remise' ||
    normalized === 'rejetee'
  ) {
    return normalized;
  }
  return 'demande';
}

function buildLifecycleCopy(params: {
  eventType: NotificationEventType;
  unionName: string;
  requestId: string;
  memberName: string;
  requestTypeLabel: string;
  matricule: string;
  region: string;
  section: string;
  notes: string;
}): {
  subject: string;
  emailTitle: string;
  accentHex: string;
  introText: string;
  whatsappHeader: string;
  whatsappIntro: string;
  closingText: string;
} {
  const { eventType, unionName, requestId, requestTypeLabel, matricule, notes } = params;
  switch (eventType) {
    case 'validation':
      return {
        subject: `${unionName} — Adhésion validée et matricule attribué (${matricule})`,
        emailTitle: 'Adhésion validée · Matricule permanent attribué',
        accentHex: '#0E7C3A',
        introText: `Félicitations ! Votre dossier d'adhésion a été validé par votre délégation. Votre matricule permanent (${matricule}) est désormais actif et votre carte officielle est transmise à l'atelier CR80 pour production.`,
        whatsappHeader: `${unionName} DIGITAL — Adhésion validée`,
        whatsappIntro: `Félicitations ! Votre dossier est validé. Matricule permanent attribué : *${matricule}*. Votre carte officielle passe en production CR80.`,
        closingText: `Consultez votre carte numérique et son QR Code depuis votre espace « Mon dossier ».`,
      };
    case 'production':
      return {
        subject: `${unionName} — Votre carte officielle est en cours de production (${matricule})`,
        emailTitle: 'Carte officielle en production (Atelier CR80)',
        accentHex: '#DF5200',
        introText: `Votre demande de carte (${requestTypeLabel}) vient d'être prise en charge par l'atelier d'édition CR80. Votre carte est en cours d'impression et de personnalisation.`,
        whatsappHeader: `${unionName} DIGITAL — Carte en production`,
        whatsappIntro: `Votre carte officielle (*${requestTypeLabel}*) est désormais *en cours de production* à l'atelier CR80.`,
        closingText: `Vous recevrez une nouvelle notification dès que la carte sera prête pour le retrait.`,
      };
    case 'prete':
      return {
        subject: `${unionName} — Votre carte officielle est prête (${matricule})`,
        emailTitle: 'Votre carte syndicale officielle est prête',
        accentHex: '#0E7C3A',
        introText: `Bonne nouvelle ! Votre carte syndicale officielle (${requestTypeLabel}) est produite, contrôlée et prête à être retirée auprès de votre section / délégation régionale.`,
        whatsappHeader: `${unionName} DIGITAL — Carte prête au retrait`,
        whatsappIntro: `Bonne nouvelle ! Votre carte officielle (*${requestTypeLabel}*) est *prête* et disponible auprès de votre délégation.`,
        closingText: `Merci de vous rapprocher de votre responsable syndical pour la remise officielle.`,
      };
    case 'remise':
      return {
        subject: `${unionName} — Confirmation de remise de votre carte (${matricule})`,
        emailTitle: 'Carte officielle remise et activée',
        accentHex: '#0E7C3A',
        introText: `La remise de votre carte syndicale officielle (${requestTypeLabel}) a bien été enregistrée. Votre carte PVC et votre QR Code de vérification sont pleinement actifs.`,
        whatsappHeader: `${unionName} DIGITAL — Carte remise`,
        whatsappIntro: `La remise de votre carte officielle (*${requestTypeLabel}*) est confirmée. Votre carte est active et vérifiable par QR Code.`,
        closingText: `Merci pour votre engagement au sein du ${unionName}.`,
      };
    case 'rejetee':
      return {
        subject: `${unionName} — Mise à jour concernant votre dossier / demande (${requestId})`,
        emailTitle: 'Action requise sur votre dossier ou demande de carte',
        accentHex: '#B91C1C',
        introText: `Votre dossier ou demande (${requestTypeLabel}) n'a pas pu être validé en l'état.${notes ? ` Motif indiqué : ${notes}` : ' Merci de vérifier vos pièces et votre photo d’identité dans votre espace « Mon dossier ».'}`,
        whatsappHeader: `${unionName} DIGITAL — Mise à jour de dossier`,
        whatsappIntro: `Votre demande (*${requestTypeLabel}*) nécessite une vérification.${notes ? ` Motif : ${notes}` : ''}`,
        closingText: `Connectez-vous à votre espace « Mon dossier » pour corriger vos informations ou contacter votre délégué régional.`,
      };
    case 'demande':
    default:
      return {
        subject: `${unionName} — Confirmation de votre demande de carte (${requestId})`,
        emailTitle: 'Demande de carte officielle enregistrée',
        accentHex: '#0E7C3A',
        introText: `Votre demande de carte syndicale officielle (${requestTypeLabel}) a bien été enregistrée et transmise à votre délégation ainsi qu'à l'atelier CR80.`,
        whatsappHeader: `${unionName} DIGITAL — Confirmation de demande de carte`,
        whatsappIntro: `Votre demande (*${requestTypeLabel}*) a bien été enregistrée.`,
        closingText: `Vous pouvez suivre l'avancement de votre carte depuis votre espace « Mon dossier » sur la plateforme ${unionName} DIGITAL.`,
      };
  }
}

interface EmailChannelResult {
  sent: boolean;
  configured: boolean;
  provider: string | null;
  recipient: string;
  messageId?: string;
  reason?: string;
  mailtoLink?: string;
}

interface WhatsAppChannelResult {
  sent: boolean;
  configured: boolean;
  provider: string | null;
  recipient: string;
  messageId?: string;
  reason?: string;
  waLink: string;
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidEmail(email: string): boolean {
  return /^[^\s@<>()[\]\\,;:\s@"]+@[^\s@<>()[\]\\,;:\s@"]+\.[^\s@<>()[\]\\,;:\s@"]{2,}$/.test(
    email,
  );
}

function normalizeWhatsAppPhone(rawPhone: string): { e164: string; digits: string } {
  const cleaned = rawPhone.replace(/[\s().-]+/g, '').trim();
  if (!cleaned) return { e164: '', digits: '' };

  let digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
  digits = digits.replace(/\D+/g, '');
  if (!digits) return { e164: '', digits: '' };

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }

  // Côte d'Ivoire 10-digit local format (e.g. 0709112233 -> 2250709112233)
  if (digits.length === 10 && digits.startsWith('0')) {
    digits = `225${digits}`;
  } else if (digits.length === 8) {
    // Legacy 8-digit CI number fallback
    digits = `225${digits}`;
  }

  if (digits.length < 8 || digits.length > 15) {
    return { e164: '', digits: '' };
  }

  return {
    e164: `+${digits}`,
    digits,
  };
}

async function sendEmailNotification(params: {
  recipientEmail: string;
  subject: string;
  textBody: string;
  htmlBody: string;
  mailtoLink: string;
}): Promise<EmailChannelResult> {
  const { recipientEmail, subject, textBody, htmlBody, mailtoLink } = params;
  if (!isValidEmail(recipientEmail)) {
    return {
      sent: false,
      configured: false,
      provider: null,
      recipient: recipientEmail,
      reason: "Adresse e-mail du membre absente ou invalide.",
      mailtoLink,
    };
  }

  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  if (resendApiKey) {
    try {
      const fromAddress = (
        process.env.RESEND_FROM ||
        process.env.SMTP_FROM ||
        'SYNAPE-CI DIGITAL <notifications@synape-ci.org>'
      ).trim();
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [recipientEmail],
          subject,
          text: textBody,
          html: htmlBody,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!resp.ok) {
        return {
          sent: false,
          configured: true,
          provider: 'resend',
          recipient: recipientEmail,
          reason: data.message || `Erreur Resend (HTTP ${resp.status}).`,
          mailtoLink,
        };
      }
      return {
        sent: true,
        configured: true,
        provider: 'resend',
        recipient: recipientEmail,
        messageId: data.id,
      };
    } catch (err) {
      return {
        sent: false,
        configured: true,
        provider: 'resend',
        recipient: recipientEmail,
        reason: err instanceof Error ? err.message : 'Échec de connexion à Resend.',
        mailtoLink,
      };
    }
  }

  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  if (smtpHost) {
    try {
      const smtpPort = Number(process.env.SMTP_PORT || '587');
      const smtpSecure =
        String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || smtpPort === 465;
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: Number.isFinite(smtpPort) ? smtpPort : 587,
        secure: smtpSecure,
        ...(smtpUser && smtpPass ? { auth: { user: smtpUser, pass: smtpPass } } : {}),
      });
      const fromAddress = (
        process.env.SMTP_FROM ||
        smtpUser ||
        'notifications@synape-ci.org'
      ).trim();
      const info = await transporter.sendMail({
        from: fromAddress,
        to: recipientEmail,
        subject,
        text: textBody,
        html: htmlBody,
      });
      return {
        sent: true,
        configured: true,
        provider: 'smtp',
        recipient: recipientEmail,
        messageId: info.messageId,
      };
    } catch (err) {
      return {
        sent: false,
        configured: true,
        provider: 'smtp',
        recipient: recipientEmail,
        reason: err instanceof Error ? err.message : 'Échec d’envoi via SMTP.',
        mailtoLink,
      };
    }
  }

  return {
    sent: false,
    configured: false,
    provider: null,
    recipient: recipientEmail,
    reason: 'Passerelle e-mail serveur (SMTP ou Resend) non configurée dans les secrets.',
    mailtoLink,
  };
}

async function sendWhatsAppNotification(params: {
  recipientPhone: string;
  messageText: string;
}): Promise<WhatsAppChannelResult> {
  const { e164, digits } = normalizeWhatsAppPhone(params.recipientPhone);
  const waLink = digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(params.messageText)}`
    : '';

  if (!digits || !e164) {
    return {
      sent: false,
      configured: false,
      provider: null,
      recipient: params.recipientPhone,
      reason: 'Numéro WhatsApp du membre absent ou invalide.',
      waLink,
    };
  }

  const waToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const waPhoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  if (waToken && waPhoneNumberId) {
    try {
      const resp = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(waPhoneNumberId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${waToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: digits,
            type: 'text',
            text: {
              preview_url: false,
              body: params.messageText,
            },
          }),
        },
      );
      const data = (await resp.json().catch(() => ({}))) as {
        messages?: { id?: string }[];
        error?: { message?: string };
      };
      if (!resp.ok) {
        return {
          sent: false,
          configured: true,
          provider: 'whatsapp_cloud_api',
          recipient: e164,
          reason: data.error?.message || `Erreur WhatsApp Cloud API (HTTP ${resp.status}).`,
          waLink,
        };
      }
      return {
        sent: true,
        configured: true,
        provider: 'whatsapp_cloud_api',
        recipient: e164,
        messageId: data.messages?.[0]?.id,
        waLink,
      };
    } catch (err) {
      return {
        sent: false,
        configured: true,
        provider: 'whatsapp_cloud_api',
        recipient: e164,
        reason: err instanceof Error ? err.message : 'Échec de connexion à WhatsApp Cloud API.',
        waLink,
      };
    }
  }

  const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = (process.env.TWILIO_WHATSAPP_FROM || '').trim();
  if (twilioSid && twilioToken && twilioFrom) {
    try {
      const fromFormatted = twilioFrom.startsWith('whatsapp:')
        ? twilioFrom
        : `whatsapp:${twilioFrom}`;
      const formBody = new URLSearchParams({
        From: fromFormatted,
        To: `whatsapp:${e164}`,
        Body: params.messageText,
      });
      const authHeader = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const resp = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authHeader}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: formBody.toString(),
        },
      );
      const data = (await resp.json().catch(() => ({}))) as { sid?: string; message?: string };
      if (!resp.ok) {
        return {
          sent: false,
          configured: true,
          provider: 'twilio_whatsapp',
          recipient: e164,
          reason: data.message || `Erreur Twilio WhatsApp (HTTP ${resp.status}).`,
          waLink,
        };
      }
      return {
        sent: true,
        configured: true,
        provider: 'twilio_whatsapp',
        recipient: e164,
        messageId: data.sid,
        waLink,
      };
    } catch (err) {
      return {
        sent: false,
        configured: true,
        provider: 'twilio_whatsapp',
        recipient: e164,
        reason: err instanceof Error ? err.message : 'Échec d’envoi via Twilio WhatsApp.',
        waLink,
      };
    }
  }

  return {
    sent: false,
    configured: false,
    provider: null,
    recipient: e164,
    reason: 'Passerelle WhatsApp Business API (Meta ou Twilio) non configurée dans les secrets.',
    waLink,
  };
}

async function verifyBearerUser(req: Request): Promise<{ uid: string; email: string } | null> {
  if (!adminApp) return null;
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: decoded.email || '',
    };
  } catch {
    return null;
  }
}

async function createAppServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/notifications/card-request', async (req: Request, res: Response) => {
    const caller = await verifyBearerUser(req);
    if (!caller) {
      res.status(401).json({
        ok: false,
        error: 'Authentification Firebase requise pour envoyer les notifications.',
      });
      return;
    }

    const body = (req.body || {}) as CardRequestNotificationBody;
    const eventType = normalizeEventType(body.eventType);
    const requestId = cleanText(body.requestId, 80);
    const memberName = cleanText(body.memberName, 160);
    const memberEmail = cleanText(body.memberEmail, 160);
    const memberPhone = cleanText(body.memberPhone, 40);
    const requestTypeLabel = cleanText(body.requestTypeLabel, 100) || 'Carte officielle CR80';
    const matricule = cleanText(body.matricule, 40) || "En attente d'attribution";
    const region = cleanText(body.region, 80);
    const section = cleanText(body.section, 80);
    const notes = cleanText(body.notes, 300);
    const unionName = cleanText(body.unionName, 120) || 'SYNAPE-CI';

    if (!requestId || !memberName) {
      res.status(400).json({
        ok: false,
        error: 'Identifiant de demande et nom du membre requis.',
      });
      return;
    }

    const copy = buildLifecycleCopy({
      eventType,
      unionName,
      requestId,
      memberName,
      requestTypeLabel,
      matricule,
      region,
      section,
      notes,
    });

    const textLines = [
      `Bonjour ${memberName},`,
      '',
      copy.introText,
      '',
      `- Référence : ${requestId}`,
      `- Matricule : ${matricule}`,
      region ? `- Région / Délégation : ${region}${section ? ` (${section})` : ''}` : '',
      notes ? `- Précision : ${notes}` : '',
      '',
      copy.closingText,
      '',
      `Cordialement,`,
      `Le Secrétariat Général National — ${unionName}`,
    ].filter(Boolean);
    const textBody = textLines.join('\n');

    const htmlBody = `
      <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #111827; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: ${copy.accentHex}; color: #ffffff; padding: 18px 24px;">
          <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.9;">${escapeHtml(unionName)} DIGITAL</div>
          <h2 style="margin: 6px 0 0; font-size: 18px;">${escapeHtml(copy.emailTitle)}</h2>
        </div>
        <div style="padding: 22px 24px; line-height: 1.6; font-size: 14px;">
          <p>Bonjour <strong>${escapeHtml(memberName)}</strong>,</p>
          <p>${escapeHtml(copy.introText)}</p>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 16px; margin: 16px 0; font-size: 13px;">
            <div><strong>Référence :</strong> ${escapeHtml(requestId)}</div>
            <div><strong>Matricule :</strong> ${escapeHtml(matricule)}</div>
            ${region ? `<div><strong>Délégation :</strong> ${escapeHtml(region)}${section ? ` · ${escapeHtml(section)}` : ''}</div>` : ''}
            ${notes ? `<div><strong>Note :</strong> ${escapeHtml(notes)}</div>` : ''}
          </div>
          <p style="font-size: 13px; color: #475569;">${escapeHtml(copy.closingText)}</p>
        </div>
      </div>
    `;

    const mailtoLink = isValidEmail(memberEmail)
      ? `mailto:${encodeURIComponent(memberEmail)}?subject=${encodeURIComponent(copy.subject)}&body=${encodeURIComponent(textBody)}`
      : '';

    const whatsappText = [
      `*${copy.whatsappHeader}*`,
      `Bonjour *${memberName}*,`,
      copy.whatsappIntro,
      `• Référence : ${requestId}`,
      `• Matricule : ${matricule}`,
      region ? `• Délégation : ${region}${section ? ` · ${section}` : ''}` : '',
      copy.closingText,
    ]
      .filter(Boolean)
      .join('\n');

    const [emailResult, whatsappResult] = await Promise.all([
      sendEmailNotification({
        recipientEmail: memberEmail,
        subject: copy.subject,
        textBody,
        htmlBody,
        mailtoLink,
      }),
      sendWhatsAppNotification({
        recipientPhone: memberPhone,
        messageText: whatsappText,
      }),
    ]);

    res.json({
      ok: true,
      requestId,
      email: emailResult,
      whatsapp: whatsappResult,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response, next: NextFunction) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        next();
      }
    });
  }

  const port = Number(process.env.PORT || '3000');
  app.listen(port, '0.0.0.0', () => {
    console.log(`SYNAPE-CI server running on http://0.0.0.0:${port}`);
  });
}

createAppServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
