# Static hosting for the game: only the files the browser loads are published.
FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY index.html style.css /srv/
COPY src /srv/src
COPY assets /srv/assets
