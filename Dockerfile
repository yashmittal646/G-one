# The whole site in one container: builds the web app, then serves it together with the API.
FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.13-slim
ENV PYTHONUNBUFFERED=1 TZ=IST-5:30 ENVIRONMENT=production WEB_DIR=/srv/web TRUSTED_PROXIES=1
WORKDIR /srv/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
COPY --from=web /web/dist /srv/web
RUN useradd --create-home app && mkdir -p data && chown -R app data
USER app
EXPOSE 8000
# One worker on purpose: the daily reminder job and the login limits live in this process.
CMD ["sh", "-c", "exec uvicorn app.server:server --host 0.0.0.0 --port ${PORT:-8000} --no-proxy-headers --no-server-header"]
