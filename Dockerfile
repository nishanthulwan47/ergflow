FROM node:24-bookworm-slim
WORKDIR /app
RUN chmod 755 /app && mkdir /data && chown node:node /data
COPY --chmod=644 index.html style.css app.js pm.js lake.svg icon.png manifest.webmanifest server.mjs ./
ENV HOST=0.0.0.0 PORT=8080 DB_PATH=/data/ergflow.sqlite
USER node
EXPOSE 8080
HEALTHCHECK CMD node -e "fetch('http://127.0.0.1:8080/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","server.mjs"]
