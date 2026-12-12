FROM golang:1.26-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/snag-api ./cmd/snag-api

# A static binary on a base with no shell or package manager, run as a non-root user.
FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/snag-api /snag-api
USER nonroot
ENTRYPOINT ["/snag-api"]
