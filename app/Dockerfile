FROM --platform=$BUILDPLATFORM golang:1.26 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
ARG VERSION=dev
ARG ERROR_RATE=0
RUN CGO_ENABLED=0 go build -trimpath \
    -ldflags "-s -w -X main.version=${VERSION} -X main.errorRateDefault=${ERROR_RATE}" \
    -o /out/promo-api .

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/promo-api /promo-api
EXPOSE 8080
USER nonroot:nonroot
ENTRYPOINT ["/promo-api"]
