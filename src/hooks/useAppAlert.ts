import { useCallback } from 'react';
import { AlertButton } from 'react-native';
import { showAppAlert, showAppError } from '../utils/appAlert';

export function useAppAlert() {
  const showError = useCallback((message?: string | null, fallbackMessage = 'Something went wrong.') => {
    showAppError(message, fallbackMessage);
  }, []);

  const showAlert = useCallback((title: string, message?: string, buttons?: AlertButton[]) => {
    showAppAlert(title, message, buttons);
  }, []);

  return { showError, showAlert };
}
