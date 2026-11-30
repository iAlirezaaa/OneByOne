FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787 DB_PATH=/data/onebyone.sqlite
COPY --chown=node:node public ./public
COPY --chown=node:node server ./server
RUN mkdir /data && chown node:node /data && chmod 700 /data
USER node
VOLUME ["/data"]
EXPOSE 8787
CMD ["node","server/api.mjs"]
