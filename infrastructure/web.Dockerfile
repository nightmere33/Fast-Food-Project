FROM node:24-bookworm-slim
WORKDIR /srv/apps/web
ENV NEXT_TELEMETRY_DISABLED=1 API_ORIGIN=http://api:8000
COPY apps/web/package*.json ./
RUN npm ci --no-audit
COPY apps/web .
COPY restaurants /srv/restaurants
RUN npm run build && chown -R node:node .next
USER node
CMD ["npm","run","start","--","-H","0.0.0.0"]
