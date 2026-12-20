package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/prometheus/client_golang/prometheus"
)

func get(t *testing.T, h http.Handler, path string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	return rec
}

func TestRootOK(t *testing.T) {
	h := newServer(0, prometheus.NewRegistry()).routes()
	rec := get(t, h, "/")
	if rec.Code != 200 || !strings.Contains(rec.Body.String(), `"service":"promo-api"`) {
		t.Fatalf("got %d %q", rec.Code, rec.Body.String())
	}
}

func TestRootAlwaysFailsAtRateOne(t *testing.T) {
	h := newServer(1, prometheus.NewRegistry()).routes()
	for i := 0; i < 20; i++ {
		if rec := get(t, h, "/"); rec.Code != 500 {
			t.Fatalf("request %d got %d, want 500", i, rec.Code)
		}
	}
}

func TestHealthzIgnoresErrorRate(t *testing.T) {
	h := newServer(1, prometheus.NewRegistry()).routes()
	if rec := get(t, h, "/healthz"); rec.Code != 200 {
		t.Fatalf("healthz got %d", rec.Code)
	}
}

func TestVersion(t *testing.T) {
	version = "v9.9.9"
	t.Cleanup(func() { version = "dev" })
	h := newServer(0, prometheus.NewRegistry()).routes()
	if got := get(t, h, "/version").Body.String(); got != "v9.9.9" {
		t.Fatalf("got %q", got)
	}
}

func TestErrorRateFromEnv(t *testing.T) {
	cases := map[string]float64{"": 0, "0.25": 0.25, "abc": 0, "2": 0, "-1": 0}
	for in, want := range cases {
		t.Setenv("ERROR_RATE", in)
		if got := errorRateFromEnv(); got != want {
			t.Errorf("ERROR_RATE=%q got %v want %v", in, got, want)
		}
	}
}

func TestMetricsCountRequests(t *testing.T) {
	h := newServer(0, prometheus.DefaultRegisterer).routes()
	get(t, h, "/")
	body := get(t, h, "/metrics").Body.String()
	if !strings.Contains(body, `promo_api_requests_total{code="200",path="/"} 1`) {
		t.Fatalf("metric missing in:\n%s", body)
	}
}
