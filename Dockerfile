FROM node:26-alpine AS ui
WORKDIR /src
COPY build.mjs free.test.mjs ./
COPY upstream/ upstream/
COPY web/ web/
RUN node build.mjs && node --test free.test.mjs

FROM golang:1.26-alpine AS backend
WORKDIR /src
COPY main.go .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /server main.go

FROM scratch
COPY --from=backend /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --from=backend /server /server
COPY --from=ui /src/web/ /web/
COPY LICENSE /LICENSE
COPY upstream/rockbenben-LICENSE /NOTICE
EXPOSE 8080 8443
ENTRYPOINT ["/server"]
