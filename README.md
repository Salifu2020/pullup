# PullUp App

A React Native mobile app that allows people to find and join sports games at public facilities. Users can discover active runs, join games, and check in using GPS.

## Features

- **Map View**: Interactive map showing all active runs with facility locations
- **Run Discovery**: Browse active sports games with details (format, time, players)
- **Join Runs**: Join any available run with one tap
- **GPS Check-In**: Check in when within 100m of the facility
- **Real-Time Updates**: Live updates when players join or leave runs
- **Create Runs**: Easily create new runs at any facility

## Tech Stack

- **Frontend**: React Native (TypeScript), Expo
- **Backend**: Supabase (PostgreSQL, Auth, Real-time)
- **Maps**: react-native-maps (Apple Maps on iOS, Google Maps on Android)
- **Navigation**: Expo Router (file-based routing)
- **Location**: expo-location

## Setup Instructions

### Prerequisites

- Node.js 18+ installed
- Expo CLI installed (`npm install -g expo-cli`)
- Supabase account (free tier works)
- iOS Simulator (for iOS development) or Android Emulator (for Android development)

### 1. Install dependencies

```bash
npm install
```

### 2. Set Up Supabase

1. Create a new project at [supabase.com](https://supabase.com)
2. Go to Settings > API and copy:
   - Project URL
   - Anon/public key
3. Run the database migration:
   - Go to SQL Editor in Supabase dashboard
   - Copy and paste the contents of `supabase/migrations/001_initial_schema.sql`
   - Run the migration
4. Add some sample facilities (or create them via the app):
   ```sql
   INSERT INTO public.facilities (name, sport_type, latitude, longitude, address)
   VALUES 
     ('Central Park Soccer Field 1', 'soccer', 40.7829, -73.9654, 'Central Park, NYC'),
     ('Basketball Court Downtown', 'basketball', 40.7580, -73.9855, '123 Main St, NYC');
   ```

### 3. Configure Environment Variables

Create a `.env` file in the root directory:

```env
EXPO_PUBLIC_SUPABASE_URL=your_supabase_project_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_your_stripe_key  # For paid runs
```

### 4. Start the App

```bash
npm start
```

Then:
- Press `i` for iOS simulator
- Press `a` for Android emulator
- Scan QR code with Expo Go app on your phone

## Project Structure

```
app/
├── _layout.tsx              # Root layout with auth provider
├── index.tsx                # Entry point (routes to auth or home)
├── (auth)/
│   ├── login.tsx           # Login screen
│   └── signup.tsx          # Sign up screen
├── (tabs)/
│   ├── _layout.tsx         # Tabs layout
│   └── index.tsx           # Home screen with map
├── run-details.tsx         # Run details and check-in screen
└── create-run.tsx          # Create new run screen

src/
├── components/
│   ├── Map/
│   │   ├── MapView.tsx     # Map component
│   │   └── RunMarker.tsx   # Run marker component
│   ├── RunCard.tsx         # Run card display
│   └── PullUpButton.tsx    # Big PullUp FAB button
├── contexts/
│   ├── AuthContext.tsx     # Authentication context
│   └── LocationContext.tsx # Location context
├── services/
│   ├── supabase.ts         # Supabase client
│   └── location.ts         # Location utilities
├── types/
│   └── index.ts            # TypeScript types
└── utils/
    └── distance.ts         # Distance calculation (Haversine)
```

## Database Schema

- **users**: User profiles (linked to Supabase Auth)
- **facilities**: Sports facilities (name, location, sport type)
- **runs**: Active games/runs (time, format, facility, status)
- **run_participants**: Join table (users who joined runs, check-in status)

## Key Features Implementation

### GPS Check-In
- Uses Haversine formula to calculate distance
- Check-in enabled when within 100m of facility
- Updates `checked_in` status in database

### Real-Time Updates
- Uses Supabase real-time subscriptions
- Live updates when:
  - New runs are created
  - Players join/leave runs
  - Check-in status changes

### Authentication
- Email/password authentication via Supabase Auth
- Secure token storage with expo-secure-store
- Auto-creates user profile on signup

## Building for Production

### iOS

```bash
eas build --platform ios
```

### Android

```bash
eas build --platform android
```

Requires EAS Build setup. See [Expo documentation](https://docs.expo.dev/build/introduction/) for details.

## Notes

- Location permissions are required for full functionality
- Apple Maps requires iOS device/simulator (Android uses Google Maps)
- For production, consider adding push notifications for run updates
- The app requires internet connection for real-time features

## License

MIT
# PullUp App

A React Native mobile app that allows people to find and join sports games at public facilities. Users can discover active runs, join games, and check in using GPS.

## Features

- **Map View**: Interactive map showing all active runs with facility locations
- **Run Discovery**: Browse active sports games with details (format, time, players)
- **Join Runs**: Join any available run with one tap
- **GPS Check-In**: Check in when within 100m of the facility
- **Real-Time Updates**: Live updates when players join or leave runs
- **Create Runs**: Easily create new runs at any facility

## Tech Stack

- **Frontend**: React Native (TypeScript), Expo
- **Backend**: Supabase (PostgreSQL, Auth, Real-time)
- **Maps**: react-native-maps (Apple Maps on iOS, Google Maps on Android)
- **Navigation**: Expo Router (file-based routing)
- **Location**: expo-location

## Setup Instructions

### Prerequisites

- Node.js 18+ installed
- Expo CLI installed (`npm install -g expo-cli`)
- Supabase account (free tier works)
- iOS Simulator (for iOS development) or Android Emulator (for Android development)

### 1. Clone and Install

```bash
npm install
```

### 2. Set Up Supabase

1. Create a new project at [supabase.com](https://supabase.com)
2. Go to Settings > API and copy:
   - Project URL
   - Anon/public key

3. Run the database migration:
   - Go to SQL Editor in Supabase dashboard
   - Copy and paste the contents of `supabase/migrations/001_initial_schema.sql`
   - Run the migration

4. Add some sample facilities (or create them via the app):
   ```sql
   INSERT INTO public.facilities (name, sport_type, latitude, longitude, address)
   VALUES 
     ('Central Park Soccer Field 1', 'soccer', 40.7829, -73.9654, 'Central Park, NYC'),
     ('Basketball Court Downtown', 'basketball', 40.7580, -73.9855, '123 Main St, NYC');
   ```

### 3. Configure Environment Variables

Create a `.env` file in the root directory:

```env
EXPO_PUBLIC_SUPABASE_URL=your_supabase_project_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_your_stripe_key  # For paid runs
```

### 4. Start the App

```bash
npm start
```

Then:
- Press `i` for iOS simulator
- Press `a` for Android emulator
- Scan QR code with Expo Go app on your phone

## Project Structure

```
app/
├── _layout.tsx              # Root layout with auth provider
├── index.tsx                # Entry point (routes to auth or home)
├── (auth)/
│   ├── login.tsx           # Login screen
│   └── signup.tsx          # Sign up screen
├── (tabs)/
│   ├── _layout.tsx         # Tabs layout
│   └── index.tsx           # Home screen with map
├── run-details.tsx         # Run details and check-in screen
└── create-run.tsx          # Create new run screen

src/
├── components/
│   ├── Map/
│   │   ├── MapView.tsx     # Map component
│   │   └── RunMarker.tsx   # Run marker component
│   ├── RunCard.tsx         # Run card display
│   └── PullUpButton.tsx    # Big PullUp FAB button
├── contexts/
│   ├── AuthContext.tsx     # Authentication context
│   └── LocationContext.tsx # Location context
├── services/
│   ├── supabase.ts         # Supabase client
│   └── location.ts         # Location utilities
├── types/
│   └── index.ts            # TypeScript types
└── utils/
    └── distance.ts         # Distance calculation (Haversine)
```

## Database Schema

- **users**: User profiles (linked to Supabase Auth)
- **facilities**: Sports facilities (name, location, sport type)
- **runs**: Active games/runs (time, format, facility, status)
- **run_participants**: Join table (users who joined runs, check-in status)

## Key Features Implementation

### GPS Check-In
- Uses Haversine formula to calculate distance
- Check-in enabled when within 100m of facility
- Updates `checked_in` status in database

### Real-Time Updates
- Uses Supabase real-time subscriptions
- Live updates when:
  - New runs are created
  - Players join/leave runs
  - Check-in status changes

### Authentication
- Email/password authentication via Supabase Auth
- Secure token storage with expo-secure-store
- Auto-creates user profile on signup

## Building for Production

### iOS

```bash
eas build --platform ios
```

### Android

```bash
eas build --platform android
```

Requires EAS Build setup. See [Expo documentation](https://docs.expo.dev/build/introduction/) for details.

## Notes

- Location permissions are required for full functionality
- Apple Maps requires iOS device/simulator (Android uses Google Maps)
- For production, consider adding push notifications for run updates
- The app requires internet connection for real-time features

## License

MIT
