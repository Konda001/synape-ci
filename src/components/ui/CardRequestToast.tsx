import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Mail,
  MessageCircle,
  X,
} from 'lucide-react';
import { CardRequestNotificationResponse } from '../../lib/notificationService';

export interface CardRequestToastState {
  type: 'success' | 'error';
  title: string;
  message: string;
  requestId?: string;
  delivery?: CardRequestNotificationResponse | null;
}

interface CardRequestToastProps {
  notification: CardRequestToastState | null;
  onClose: () => void;
}

export const CardRequestToast: React.FC<CardRequestToastProps> = ({
  notification,
  onClose,
}) => {
  if (!notification) return null;

  return (
    <div
      role={notification.type === 'error' ? 'alert' : 'status'}
      aria-live="assertive"
      className={`fixed bottom-5 right-5 z-50 w-[min(94vw,440px)] rounded-2xl border shadow-2xl p-4 space-y-3 bg-white ${
        notification.type === 'success'
          ? 'border-emerald-300 ring-2 ring-emerald-500/20'
          : 'border-red-300 ring-2 ring-red-500/20'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          {notification.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-[#0E7C3A] shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          )}
          <div className="min-w-0">
            <div
              className={`text-sm font-bold ${
                notification.type === 'success' ? 'text-emerald-950' : 'text-red-900'
              }`}
            >
              {notification.title}
            </div>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              {notification.message}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-slate-400 hover:text-slate-700 rounded-md shrink-0"
          aria-label="Fermer la notification"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {notification.delivery && (
        <div className="pt-2.5 border-t border-slate-100 space-y-2 text-xs">
          <div className="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="flex items-start gap-2 min-w-0">
              <Mail
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  notification.delivery.email.sent ? 'text-[#0E7C3A]' : 'text-amber-600'
                }`}
              />
              <div className="min-w-0">
                <div className="font-semibold text-slate-900">
                  {notification.delivery.email.sent
                    ? 'Notification e-mail envoyée'
                    : 'Notification e-mail'}
                </div>
                <div className="text-[11px] text-slate-600 break-all">
                  {notification.delivery.email.sent
                    ? `Confirmée à ${notification.delivery.email.recipient}`
                    : notification.delivery.email.reason ||
                      `Destinataire : ${notification.delivery.email.recipient || 'Non renseigné'}`}
                </div>
              </div>
            </div>
            {!notification.delivery.email.sent && notification.delivery.email.mailtoLink && (
              <a
                href={notification.delivery.email.mailtoLink}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#111827] hover:bg-slate-800 rounded-md whitespace-nowrap shrink-0"
              >
                <Mail className="w-3 h-3" />
                Envoyer
              </a>
            )}
          </div>

          <div className="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="flex items-start gap-2 min-w-0">
              <MessageCircle
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  notification.delivery.whatsapp.sent ? 'text-[#0E7C3A]' : 'text-emerald-700'
                }`}
              />
              <div className="min-w-0">
                <div className="font-semibold text-slate-900">
                  {notification.delivery.whatsapp.sent
                    ? 'Notification WhatsApp envoyée'
                    : 'Notification WhatsApp'}
                </div>
                <div className="text-[11px] text-slate-600 font-mono-tabular break-all">
                  {notification.delivery.whatsapp.sent
                    ? `Confirmée au ${notification.delivery.whatsapp.recipient}`
                    : notification.delivery.whatsapp.reason ||
                      `Numéro : ${notification.delivery.whatsapp.recipient || 'Non renseigné'}`}
                </div>
              </div>
            </div>
            {!notification.delivery.whatsapp.sent && notification.delivery.whatsapp.waLink && (
              <a
                href={notification.delivery.whatsapp.waLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#0E7C3A] hover:bg-[#095E2B] rounded-md whitespace-nowrap shrink-0"
              >
                WhatsApp
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
