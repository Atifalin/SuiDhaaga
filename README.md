# 🧵 SuiDhaaga (सुई धागा)

> **Fast, private, local-first personal credit card expense tracker for Android & iOS.**

[![Release](https://img.shields.io/github/v/release/Atifalin/SuiDhaaga?label=Latest%20Release&color=blue)](https://github.com/Atifalin/SuiDhaaga/releases)
[![Expo SDK](https://img.shields.io/badge/Expo-SDK%2057-black?logo=expo)](https://expo.dev)
[![React Native](https://img.shields.io/badge/React%20Native-0.86-61DAFB?logo=react)](https://reactnative.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-blue?logo=typescript)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

---

## 📱 About SuiDhaaga

**SuiDhaaga** is designed around one primary job: **recording a credit card expense in under 10 seconds**. It offers a calm, premium, card-first mobile experience that works 100% offline with zero cloud dependency.

### ✨ Key Features

- 💳 **3D Interactive Card Carousel**: Realistic, swipeable cards built with `react-native-reanimated` & `react-native-gesture-handler`.
- ⚡ **10-Second Expense Entry**: Select card, enter amount & merchant/particular, pick category, attach receipt, and save seamlessly.
- 🔒 **Local-First & Private**: Powered by SQLite (`expo-sqlite`). No full card numbers, CVVs, PINs, or cloud server requirements.
- 🛡️ **Biometric App Lock**: Secure app access using device Biometrics (Fingerprint / Face Unlock) or device PIN with configurable auto-lock.
- 📊 **Insightful Dashboard**: Spending trends, donut breakdowns by category, monthly cycle comparisons, and analytics powered by `react-native-gifted-charts`.
- 🧾 **Receipt Attachments**: Capture camera photos or attach gallery screenshots stored locally on device.
- 📅 **Statement & Due Date Tracking**: Monitor billing cycles, due dates, credit limits, and available balances.
- 💾 **Backup & Restore**: Full SQLite database export/import, automated backups, and CSV/JSON transaction data export.
- 🗑️ **Trash & Soft Delete**: Safely recover accidentally deleted transactions.
- 🏦 **Cash & Bank**: Track bank accounts and a cash wallet — UPI/debit spends, ATM withdrawals, cash on hand — separately from cards.
- 📜 **Activity Log**: A plain-English log of everything the app saw and did (SMS, notifications, confirmations, edits), grouped by day.
- 🔍 **Smarter capture**: Bank/UPI SMS (Indian Bank, SBI, HDFC, ICICI…) and PhonePe/GPay/Paytm notifications are parsed into a review inbox; nothing is saved without confirmation.

---

## 📥 Download APK

You can download the pre-built Android APK directly from the [GitHub Releases](https://github.com/Atifalin/SuiDhaaga/releases) page:

👉 **[Download Latest APK (v1.0.0)](https://github.com/Atifalin/SuiDhaaga/releases/latest)**

---

## 🛠️ Tech Stack

- **Framework**: [Expo SDK 57](https://expo.dev) + [React Native 0.86](https://reactnative.dev)
- **Routing**: [Expo Router](https://docs.expo.dev/router/introduction/) (File-based navigation)
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **State Management**: [Zustand](https://github.com/pmndrs/zustand)
- **Database**: [expo-sqlite](https://docs.expo.dev/versions/latest/sdk/sqlite/)
- **Security & Storage**: [expo-secure-store](https://docs.expo.dev/versions/latest/sdk/securestore/), [expo-local-authentication](https://docs.expo.dev/versions/latest/sdk/local-authentication/)
- **Animations & Gestures**: `react-native-reanimated`, `react-native-gesture-handler`
- **Forms & Validation**: `react-hook-form`, `zod`
- **Charts**: `react-native-gifted-charts`, `react-native-svg`

---

## 🚀 Getting Started

### Prerequisites

- Node.js (v18 or newer)
- npm or yarn
- Expo Go app on your physical device OR Android Studio / Xcode simulator

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Atifalin/SuiDhaaga.git
   cd SuiDhaaga
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start the development server:**
   ```bash
   npx expo start
   ```

4. **Run on Android / iOS:**
   - Press `a` in the terminal to launch the Android emulator.
   - Press `i` to launch the iOS simulator.
   - Scan the QR code with **Expo Go** on your device.

---

## 🏗️ Building with EAS

To generate an Android APK using Expo Application Services (EAS):

```bash
# Install EAS CLI globally if not already installed
npm install -g eas-cli

# Log in to your Expo account
eas login

# Build APK (Preview profile)
eas build -p android --profile preview
```

---

## 📂 Project Structure

```
SuiDhaaga/
├── app/                      # Expo Router screens and routes
│   ├── (auth)/               # Biometric / PIN unlock screen
│   ├── (tabs)/               # Bottom tab navigation (Home, Dashboard, Settings)
│   ├── cards/                # Card management & detail screens
│   ├── categories/           # Category management
│   ├── settings/             # Preferences, Backup, Export, Trash
│   ├── statements/           # Billing statement cycles
│   └── transactions/         # Add, edit, details, and history
├── assets/                   # App icons, splash screens, and images
├── src/
│   ├── components/           # UI components (3D Card Carousel, Charts, Forms)
│   ├── constants/            # App constants, theme palettes, and tokens
│   ├── database/             # SQLite migrations, schema, and repositories
│   ├── hooks/                # Custom React hooks
│   ├── services/             # Biometrics, receipts, backup & export services
│   ├── store/                # Zustand global state slices
│   └── types/                # TypeScript models and interfaces
├── app.json                  # Expo project configuration
└── eas.json                  # EAS Build configuration
```

---

## 📄 License

This project is licensed under the MIT License.
