// promo-api is the workload Kargo promotes. Small on purpose: health, version,
// a request that can fail on demand, and Prometheus metrics for verification.
package main

import (
	"encoding/json"
	"log/slog"
	"math/rand"
	"net/http"
	"os"
	"strconv"
	"time"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promhttp"
)

// Set at build time: -ldflags "-X main.version=v0.2.0 -X main.errorRateDefault=0.5"
var (
	version          = "dev"
	errorRateDefault = "0"
)

type server struct {
	errorRate float64
	rng       *rand.Rand
	requests  *prometheus.CounterVec
	latency   *prometheus.HistogramVec
}

func newServer(errorRate float64, reg prometheus.Registerer) *server {
	s := &server{
		errorRate: errorRate,
		rng:       rand.New(rand.NewSource(time.Now().UnixNano())), //nolint:gosec // fault injection, not security
		requests: prometheus.NewCounterVec(prometheus.CounterOpts{
			Name: "promo_api_requests_total",
			Help: "HTTP requests by path and status code.",
		}, []string{"path", "code"}),
		latency: prometheus.NewHistogramVec(prometheus.HistogramOpts{
			Name:    "promo_api_request_seconds",
			Help:    "HTTP request latency.",
			Buckets: prometheus.DefBuckets,
		}, []string{"path"}),
	}
	reg.MustRegister(s.requests, s.latency)
	return s
}

type statusWriter struct {
	http.ResponseWriter
	code int
}

func (w *statusWriter) WriteHeader(c int) { w.code = c; w.ResponseWriter.WriteHeader(c) }

func (s *server) instrument(path string, h http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		sw := &statusWriter{ResponseWriter: w, code: http.StatusOK}
		h(sw, r)
		s.requests.WithLabelValues(path, strconv.Itoa(sw.code)).Inc()
		s.latency.WithLabelValues(path).Observe(time.Since(start).Seconds())
	}
}

func (s *server) root(w http.ResponseWriter, _ *http.Request) {
	if s.errorRate > 0 && s.rng.Float64() < s.errorRate {
		http.Error(w, "injected failure", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	host, _ := os.Hostname()
	_ = json.NewEncoder(w).Encode(map[string]string{"service": "promo-api", "version": version, "pod": host})
}

func (s *server) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/", s.instrument("/", s.root))
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write([]byte("ok")) })
	mux.HandleFunc("/version", func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write([]byte(version)) })
	mux.Handle("/metrics", promhttp.Handler())
	return mux
}

func errorRateFromEnv() float64 {
	raw := os.Getenv("ERROR_RATE")
	if raw == "" {
		raw = errorRateDefault
	}
	v, err := strconv.ParseFloat(raw, 64)
	if err != nil || v < 0 || v > 1 {
		slog.Warn("bad ERROR_RATE, using 0", "value", raw)
		return 0
	}
	return v
}

func main() {
	addr := ":8080"
	if p := os.Getenv("PORT"); p != "" {
		addr = ":" + p
	}
	s := newServer(errorRateFromEnv(), prometheus.DefaultRegisterer)
	slog.Info("starting", "addr", addr, "version", version, "errorRate", s.errorRate)
	srv := &http.Server{Addr: addr, Handler: s.routes(), ReadHeaderTimeout: 5 * time.Second}
	if err := srv.ListenAndServe(); err != nil {
		slog.Error("server stopped", "err", err)
		os.Exit(1)
	}
}
