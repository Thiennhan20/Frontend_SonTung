import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type ToastTone = 'success' | 'warning' | 'error' | 'info';

export interface ToastMessage {
  id: string;
  title: string;
  subtitle?: string;
  tone: ToastTone;
}

interface ToastActionsValue {
  showToast: (title: string, tone?: ToastTone, subtitle?: string) => void;
  dismissToast: () => void;
}

const ToastStateContext = createContext<ToastMessage | null>(null);
const ToastActionsContext = createContext<ToastActionsValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(timer);
  }, [toast]);

  const dismissToast = useCallback(() => setToast(null), []);

  const showToast = useCallback((title: string, tone: ToastTone = 'info', subtitle?: string) => {
    setToast({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      subtitle,
      tone,
    });
  }, []);

  const actions = useMemo(() => ({ showToast, dismissToast }), [showToast, dismissToast]);

  return (
    <ToastActionsContext.Provider value={actions}>
      <ToastStateContext.Provider value={toast}>{children}</ToastStateContext.Provider>
    </ToastActionsContext.Provider>
  );
}

export function useToastState() {
  const toast = useContext(ToastStateContext);
  const actions = useContext(ToastActionsContext);
  if (!actions) throw new Error('useToastState must be used within ToastProvider');
  return { toast, dismissToast: actions.dismissToast };
}

export function useToastActions() {
  const actions = useContext(ToastActionsContext);
  if (!actions) throw new Error('useToastActions must be used within ToastProvider');
  return actions;
}

