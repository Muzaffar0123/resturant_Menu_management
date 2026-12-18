FROM node:22-alpine AS build
ARG VITE_API_URL=/api
ARG VITE_POLL_INTERVAL=7
ARG VITE_MAX_UPLOAD_MB=5
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_POLL_INTERVAL=$VITE_POLL_INTERVAL
ENV VITE_MAX_UPLOAD_MB=$VITE_MAX_UPLOAD_MB
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --retries=3 \
	CMD wget -q --spider http://127.0.0.1:8080/ || exit 1
