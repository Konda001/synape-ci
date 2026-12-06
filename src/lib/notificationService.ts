import { auth } from './firebase';

export interface EmailDispatchResult {
  sent: boolean;
  configured: boolean;
  provider: string | null;
  recipient: string;
  messageId?: string;
  reason?: string;
  mailtoLink?: string;
}

export interface WhatsAppDispatchResult {
  sent: boolean;
  configured: boolean;
  provider: string | null;
  recipient: string;
  messageId?: string;
  reason?: string;
  waLink: string;
}

export interface CardRequestNotificationResponse {
  ok: boolean;
  requestId: string;
  email: EmailDispatchResult;
  whatsapp: WhatsAppDispatchResult;
  error?: string;
}

export type NotificationEventType =
  | 'demande'
  | 'validation'
  | 'production'
  | 'prete'
  | 'remise'
  | 'rejetee';

export interface SendCardRequestNotificationPayload {
  eventType?: NotificationEventType;
  requestId: string;
  memberName: string;
  memberEmail: string;
  memberPhone: string;
  requestType: string;
  requestTypeLabel: string;
  matricule: string;
  region: string;
  section: string;
  notes?: string;
  unionName?: string;
}

function normalizeClientWhatsAppDigits(rawPhone: string): string {
  const cleaned = rawPhone.replace(/[\s().-]+/g, '').trim();
  if (!cleaned) return '';
  let digits = cleaned.replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.length === 10 && digits.startsWith('0')) {
    digits = `225${digits}`;
  } else if (digits.length === 8) {
    digits = `225${digits}`;
  }
  if (digits.length < 8 || digits.length > 15) return '';
  return digits;
}

function getClientEventCopy(payload: SendCardRequestNotificationPayload): {
  subject: string;
  waHeader: string;
  introLine: string;
} {
  const unionName = payload.unionName || 'SYNAPE-CI';
  const matricule = payload.matricule || "En attente d'attribution";
  switch (payload.eventType) {
    case 'validation':
      return {
        subject: `${unionName} — Adhésion validée et matricule attribué (${matricule})`,
        waHeader: `${unionName} DIGITAL — Adhésion validée`,
        introLine: `Félicitations ! Votre dossier est validé. Matricule permanent attribué : ${matricule}.`,
      };
    case 'production':
      return {
        subject: `${unionName} — Votre carte officielle est en cours de production (${matricule})`,
        waHeader: `${unionName} DIGITAL — Carte en production`,
        introLine: `Votre carte officielle (${payload.requestTypeLabel}) est en cours de production CR80.`,
      };
    case 'prete':
      return {
        subject: `${unionName} — Votre carte officielle est prête (${matricule})`,
        waHeader: `${unionName} DIGITAL — Carte prête au retrait`,
        introLine: `Votre carte officielle (${payload.requestTypeLabel}) est prête pour retrait.`,
      };
    case 'remise':
      return {
        subject: `${unionName} — Confirmation de remise de votre carte (${matricule})`,
        waHeader: `${unionName} DIGITAL — Carte remise`,
        introLine: `La remise de votre carte officielle (${payload.requestTypeLabel}) est confirmée.`,
      };
    case 'rejetee':
      return {
        subject: `${unionName} — Mise à jour de votre dossier (${payload.requestId})`,
        waHeader: `${unionName} DIGITAL — Mise à jour de dossier`,
        introLine: `Votre demande (${payload.requestTypeLabel}) nécessite une vérification.${payload.notes ? ` Motif : ${payload.notes}` : ''}`,
      };
    case 'demande':
    default:
      return {
        subject: `${unionName} — Confirmation de votre demande de carte (${payload.requestId})`,
        waHeader: `${unionName} DIGITAL — Confirmation de demande de carte`,
        introLine: `Votre demande (${payload.requestTypeLabel}) a bien été enregistrée.`,
      };
  }
}

function buildFallbackNotificationResult(
  payload: SendCardRequestNotificationPayload,
  reason: string,
): CardRequestNotificationResponse {
  const digits = normalizeClientWhatsAppDigits(payload.memberPhone);
  const copy = getClientEventCopy(payload);
  const waText = [
    `*${copy.waHeader}*`,
    `Bonjour *${payload.memberName}*,`,
    copy.introLine,
    `• Référence : ${payload.requestId}`,
    `• Matricule : ${payload.matricule || "En attente d'attribution"}`,
    payload.region
      ? `• Délégation : ${payload.region}${payload.section ? ` · ${payload.section}` : ''}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const waLink = digits ? `https://wa.me/${digits}?text=${encodeURIComponent(waText)}` : '';
  const cleanEmail = payload.memberEmail.trim();
  const isEmailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail);
  const emailBody = [
    `Bonjour ${payload.memberName},`,
    '',
    copy.introLine,
    `Référence : ${payload.requestId}`,
    `Matricule : ${payload.matricule || "En attente d'attribution"}`,
    payload.region ? `Délégation : ${payload.region}${payload.section ? ` (${payload.section})` : ''}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  const mailtoLink = isEmailOk
    ? `mailto:${encodeURIComponent(cleanEmail)}?subject=${encodeURIComponent(copy.subject)}&body=${encodeURIComponent(emailBody)}`
    : '';

  return {
    ok: false,
    requestId: payload.requestId,
    email: {
      sent: false,
      configured: false,
      provider: null,
      recipient: cleanEmail,
      reason,
      mailtoLink,
    },
    whatsapp: {
      sent: false,
      configured: false,
      provider: null,
      recipient: digits ? `+${digits}` : payload.memberPhone.trim(),
      reason,
      waLink,
    },
    error: reason,
  };
}

export async function dispatchCardRequestNotifications(
  payload: SendCardRequestNotificationPayload,
): Promise<CardRequestNotificationResponse> {
  try {
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
    if (!idToken) {
      return buildFallbackNotificationResult(
        payload,
        'Session Firebase non authentifiée pour la passerelle de notifications.',
      );
    }

    const response = await fetch('/api/notifications/card-request', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });

    const data = (await response.json().catch(() => null)) as
      | CardRequestNotificationResponse
      | { error?: string }
      | null;

    if (!response.ok || !data || !('email' in data) || !('whatsapp' in data)) {
      const errMsg =
        (data && 'error' in data && typeof data.error === 'string' && data.error) ||
        `Service de notification indisponible (HTTP ${response.status}).`;
      return buildFallbackNotificationResult(payload, errMsg);
    }

    return data;
  } catch (err) {
    const reason =
      err instanceof Error ? err.message : 'Impossible de joindre le serveur de notifications.';
    return buildFallbackNotificationResult(payload, reason);
  }
}

export function formatFriendlyFirestoreError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return "Autorisation refusée par la base de données pour cette opération. Vérifiez que votre dossier est valide et connecté au bon compte.";
  }
  if (
    lower.includes('the client is offline') ||
    lower.includes('unavailable') ||
    lower.includes('network-request-failed')
  ) {
    return 'Connexion réseau ou serveur temporairement indisponible. Vérifiez votre connexion Internet et réessayez.';
  }
  if (lower.includes('invalid-argument')) {
    return 'Certaines informations du dossier sont invalides ou dépassent la taille autorisée.';
  }
  return `Erreur lors de l'envoi : ${raw}`;
}
