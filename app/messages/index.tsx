import { useEffect } from 'react';
import { useRouter } from 'expo-router';

/**
 * Redirect to the Messages tab.
 * This route exists to support the /messages/[conversationId] sibling route.
 * The primary messages list is now at /(tabs)/messages.
 */
export default function MessagesRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/(tabs)/messages');
  }, []);

  return null;
}
