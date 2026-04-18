# DealFlow Backend MVP

Backend MVP para DealFlow AI usando Fastify, PostgreSQL, Redis y BullMQ.

## Incluye

- OAuth 2.0 para app publica de HubSpot
- Webhook receiver con validacion de firma
- Cola BullMQ para procesar analisis de deals
- Integracion de IA desacoplada con proveedor `mock` u `openai`
- Persistencia multi-tenant con Prisma sobre PostgreSQL
- Endpoints para CRM card y acciones manuales

## Requisitos

- Node.js 20+
- PostgreSQL
- Redis

## Configuracion

1. Copia `.env.example` a `.env` y completa credenciales.
2. Instala dependencias con `npm install`.
3. Genera Prisma con `npm run prisma:generate`.
4. Crea la base con `npm run prisma:push` o `npm run prisma:migrate`.
5. Inicia la API con `npm run dev`.
6. Inicia el worker con `npm run dev:worker`.

## Endpoints principales

- `GET /health`
- `GET /oauth/install`
- `GET /oauth/callback`
- `POST /webhooks/hubspot`
- `GET /crm-card/deals/:dealId`
- `POST /actions/deals/:dealId/reanalyze`
- `POST /actions/deals/:dealId/create-task`
- `POST /actions/deals/:dealId/generate-draft`
- `POST /actions/deals/:dealId/publish-note`

## Notas de integracion con HubSpot

- La UI extension debe enviar `x-hubspot-portal-id` en las llamadas al backend.
- Debes agregar el dominio HTTPS del backend a `permittedUrls.fetch` del app manifest.
- La card debe vivir sobre deals, no contacts.
- Crea estas propiedades personalizadas en el deal para reflejar el analisis:
  - `dealflow_ai_score`
  - `dealflow_ai_temperature`
  - `dealflow_ai_reason`
  - `dealflow_ai_recommended_action`
  - `dealflow_ai_last_analyzed_at`

## Modo IA

- `AI_PROVIDER=mock`: no consume tokens y sirve para desarrollo.
- `AI_PROVIDER=openai`: usa `OPENAI_API_KEY` y `AI_MODEL`.