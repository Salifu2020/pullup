import * as Calendar from 'expo-calendar';
import * as SecureStore from 'expo-secure-store';

const EVENT_KEY_PREFIX = 'calendar_event_run_';

async function getDefaultCalendarId(): Promise<string | null> {
  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  // Prefer a writable primary calendar if possible
  const writable = calendars.filter((c) => c.allowsModifications);
  const primary = writable.find((c) => (c as any).isPrimary) || writable[0];
  return primary?.id || null;
}

export async function ensureCalendarPermission(): Promise<boolean> {
  const { status } = await Calendar.requestCalendarPermissionsAsync();
  return status === 'granted';
}

export async function getSavedCalendarEventId(runId: string): Promise<string | null> {
  return (await SecureStore.getItemAsync(`${EVENT_KEY_PREFIX}${runId}`)) || null;
}

async function setSavedCalendarEventId(runId: string, eventId: string | null) {
  const key = `${EVENT_KEY_PREFIX}${runId}`;
  if (!eventId) {
    await SecureStore.deleteItemAsync(key);
    return;
  }
  await SecureStore.setItemAsync(key, eventId);
}

export async function addRunToCalendar(params: {
  runId: string;
  title: string;
  startDate: Date;
  endDate?: Date;
  location?: string;
  notes?: string;
}): Promise<string | null> {
  const granted = await ensureCalendarPermission();
  if (!granted) return null;

  const calendarId = await getDefaultCalendarId();
  if (!calendarId) return null;

  // Avoid duplicate events if we already created one
  const existing = await getSavedCalendarEventId(params.runId);
  if (existing) return existing;

  const endDate =
    params.endDate || new Date(params.startDate.getTime() + 60 * 60 * 1000); // default: 1 hour

  const eventId = await Calendar.createEventAsync(calendarId, {
    title: params.title,
    startDate: params.startDate,
    endDate,
    location: params.location,
    notes: params.notes,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });

  await setSavedCalendarEventId(params.runId, eventId);
  return eventId;
}

export async function removeRunFromCalendar(runId: string): Promise<boolean> {
  const granted = await ensureCalendarPermission();
  if (!granted) return false;

  const eventId = await getSavedCalendarEventId(runId);
  if (!eventId) return true;

  try {
    await Calendar.deleteEventAsync(eventId);
  } catch {
    // If event was manually deleted, treat as success
  }

  await setSavedCalendarEventId(runId, null);
  return true;
}

