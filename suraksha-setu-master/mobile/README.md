Suraksha Setu – Mobile (Expo)

Overview
- Expo SDK 51, React Native 0.76
- Navigation: @react-navigation/native + native-stack
- API: axios to backend at extra.apiUrl (defaults to http://localhost:3000/api/v1)
- Realtime: socket.io-client listening to incident.created
- Media: expo-image-picker with MinIO presign PUT

Run
1. Install deps in this folder:
   - npm install --legacy-peer-deps
2. Start Metro:
   - npm start
3. Press a to run on Android emulator/device, or i for iOS (on macOS).

Configure API URL
- Edit app/app.json -> expo.extra.apiUrl to point to your backend, e.g. "http://192.168.1.5:3000/api/v1" so a physical device can reach your machine.

Screens
- Login: login/register; on email_unconfirmed it navigates to Confirm
- Confirm: confirm by code or token
- Report: create incident; optional image upload via presign

Notes
- If image upload fails due to CORS on MinIO, ensure MinIO allows presigned PUT from your device origin or use the proxy /media/upload endpoint instead.
