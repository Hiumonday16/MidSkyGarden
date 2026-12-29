# Một container phục vụ cả game lẫn API.
FROM node:24-slim AS web
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html tsconfig.json vite.config.ts ./
COPY public ./public
COPY tools/i18n.mjs ./tools/
COPY src ./src
RUN npm run build:online

FROM python:3.13-slim
WORKDIR /srv/server
ENV PYTHONUNBUFFERED=1 PYTHONUTF8=1 DIST_DIR=/srv/dist-online PORT=8000
COPY server/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY server/app ./app
COPY server/migrations ./migrations
COPY --from=web /src/dist-online /srv/dist-online
USER nobody
CMD ["sh", "-c", "flask --app app:create_app db upgrade && exec gunicorn 'app:create_app()' --bind 0.0.0.0:$PORT --workers 1 --threads 8 --access-logfile - --no-control-socket"]
