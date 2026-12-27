import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertCircle, Info, X, AlertTriangle } from 'lucide-react';

type ToastType = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
}

interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

interface FeedbackContextValue {
  notify: (message: string, type?: ToastType) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [dialog, setDialog] = useState<{
    options: ConfirmOptions;
    resolve: (value: boolean) => void;
  } | null>(null);

  const notify = useCallback((message: string, type: ToastType = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setDialog({ options, resolve });
    });
  }, []);

  const handleDialogChoice = (result: boolean) => {
    if (dialog) {
      dialog.resolve(result);
      setDialog(null);
    }
  };

  return (
    <FeedbackContext.Provider value={{ notify, confirm }}>
      {children}

      {/* Toast stack */}
      <div
        aria-live="polite"
        className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-lg border shadow-lg text-sm animate-gentle-fade ${
              toast.type === 'success'
                ? 'bg-forest-950 text-white border-forest-800'
                : toast.type === 'error'
                ? 'bg-red-950 text-white border-red-800'
                : 'bg-navy-900 text-white border-navy-700'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
            )}
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              className="text-white/70 hover:text-white transition-colors"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Confirmation dialog */}
      {dialog && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-navy-950/60 backdrop-blur-[2px] p-4 animate-gentle-fade"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
        >
          <div className="bg-white border border-[#dcebe2] rounded-[28px] shadow-2xl max-w-md w-full p-6">
            <div className="flex items-start gap-3.5">
              <div
                className={`p-2.5 rounded-full shrink-0 ${
                  dialog.options.destructive ? 'bg-red-50 text-red-700' : 'bg-[#e3f3ea] text-[#0E6B3A]'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 id="confirm-dialog-title" className="font-display text-base font-bold text-[#0c1b14]">
                  {dialog.options.title}
                </h3>
                <p className="mt-1.5 text-sm text-[#41544a] leading-relaxed">
                  {dialog.options.description}
                </p>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => handleDialogChoice(false)}
                className="px-5 py-2 text-sm font-medium text-[#2a3e34] bg-[#eaf5ee] hover:bg-[#dcebe2] rounded-full transition-colors whitespace-nowrap"
              >
                {dialog.options.cancelLabel || 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => handleDialogChoice(true)}
                className={`px-5 py-2 text-sm font-semibold text-white rounded-full transition-colors whitespace-nowrap ${
                  dialog.options.destructive
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-[#0E6B3A] hover:bg-[#0a542d]'
                }`}
              >
                {dialog.options.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  );
}

export function useFeedback(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error('useFeedback must be used within FeedbackProvider');
  return ctx;
}
