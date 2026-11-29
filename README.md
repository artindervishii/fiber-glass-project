# fiberglass-aa

Employee mobile app (`mobile/`, Expo) and backend (`backend/`, Spring Boot). The design export lives in `design/`.

## Run locally

1. Copy `.env.example` to `.env` and set `POSTGRES_PASSWORD`, `DB_PASSWORD` and `JWT_SECRET`.
2. Start the database: `docker compose up -d db`
3. Start the backend: `cd backend && ./gradlew bootRun` (Swagger UI: http://localhost:8080/swagger-ui.html)
4. Start the app on the Android emulator: `cd mobile && npm install && npx expo run:android`

## Test

- Backend: `cd backend && ./gradlew test` (Docker must be running)
- Mobile: `cd mobile && npm test && npm run typecheck`
