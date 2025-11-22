Quick start (Windows PowerShell):

- Backend + infra: use Docker Desktop installed.

1. docker-compose up -d --build
2. Open http://localhost:3000/api for Swagger UI

- Dashboard:

1. cd frontend/dashboard; npm i; npm run dev
2. Open http://localhost:3001 (set port via NEXT_PUBLIC_PORT if needed)

- Mobile:

1. cd mobile/app; npm i; npm start
2. Use Expo Go to scan the QR
