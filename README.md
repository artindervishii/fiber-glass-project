# fiberglass-aa

Employee mobile app (`mobile/`, Expo) and backend (`backend/`, Spring Boot). The design export lives in `design/`.

## Run locally

1. Copy `.env.example` to `.env` and set `POSTGRES_PASSWORD`, `DB_PASSWORD` and `JWT_SECRET`.
2. Start the database and the development mail inbox: `docker compose up -d db mail` (inbox at http://localhost:8025)
3. Start the backend: `cd backend && ./gradlew bootRun` (Swagger UI: http://localhost:8080/swagger-ui.html)
4. Start the app on the Android emulator: `cd mobile && npm install && npx expo run:android`

## Dev accounts

Seeded only in the `dev` profile (never in other environments). All use the dev password `fiberglass-dev`; log in with the employee number or the email.

| Role | Employee number | Email |
| --- | --- | --- |
| Super admin | FG-0001 | admin@fiberglass-aa.test |
| HR manager | FG-0002 | hr@fiberglass-aa.test |
| Payroll | FG-0003 | payroll@fiberglass-aa.test |
| Supervisor of Crew 4 (Markus Vogel) | FG-1001 | markus.vogel@fiberglass-aa.test |
| Employee (Arben Krasniqi) | FG-2041 | arben.krasniqi@fiberglass-aa.test |
| Employee (Dardan Berisha) | FG-2042 | dardan.berisha@fiberglass-aa.test |
| Employee (Lena Schulz) | FG-2043 | lena.schulz@fiberglass-aa.test |

The seed also creates Crew 4, the FTTH Leipzig-Gohlis project (Lot 3, Lot 4), the Leipzig depot and the crew's assignments.

## Test

- Backend: `cd backend && ./gradlew test` (Docker must be running)
- Mobile: `cd mobile && npm test && npm run typecheck`
