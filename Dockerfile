FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202
WORKDIR /app
RUN install -d -m 700 -o node -g node /data
COPY --chown=node:node .next/standalone ./
COPY --chown=node:node .next/static ./.next/static
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 STUDIO_DB=/data/studio.db
USER node
EXPOSE 3000
CMD ["node","server.js"]
