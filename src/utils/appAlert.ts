import { Alert, AlertButton } from 'react-native';

const DEFAULT_ERROR_TITLE = 'Error';

/** Central place for error UX (swap for toast/snackbar later). */
export function showAppError(message?: string | null, fallbackMessage = 'Something went wrong.') {
  const raw = message != null ? String(message).trim() : '';
  const msg = raw.length > 0 ? raw : fallbackMessage;
  Alert.alert(DEFAULT_ERROR_TITLE, msg);
}

export function showAppAlert(title: string, message?: string, buttons?: AlertButton[]) {
  Alert.alert(title, message, buttons);
}
