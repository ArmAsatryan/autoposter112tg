FROM node:22-bookworm

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json* ./
COPY apps ./apps
COPY packages ./packages
COPY tsconfig.base.json vitest.config.ts ./

RUN npm install
RUN npm run db:generate

ENV DATABASE_URL=postgresql://publisher:publisher@postgres:5432/telegram_publisher?schema=public
EXPOSE 3000 4000

CMD ["npm", "run", "start", "-w", "@publisher/api"]
