// Dagger module for promo-api. The same functions run on a laptop and in CI,
// so "works on my machine" and "works in the pipeline" are the same container steps.
//
//	dagger call test
//	dagger call build --version v0.1.0 publish --address ttl.sh/promo-api-demo:1h
//	dagger call scan
//	dagger call check
package main

import (
	"context"
	"fmt"
	"strings"

	"dagger/promo/internal/dagger"
)

type Promo struct{}

const goImage = "golang:1.26"
const trivyImage = "aquasec/trivy:0.58.1"

func (m *Promo) goBase(source *dagger.Directory) *dagger.Container {
	return dag.Container().
		From(goImage).
		WithMountedCache("/go/pkg/mod", dag.CacheVolume("promo-go-mod")).
		WithMountedCache("/root/.cache/go-build", dag.CacheVolume("promo-go-build")).
		WithDirectory("/src", source).
		WithWorkdir("/src/app")
}

// Test runs vet, race tests and enforces a coverage floor.
func (m *Promo) Test(
	ctx context.Context,
	// +defaultPath="/"
	// +ignore=[".git", "site", "terraform/**/.terraform"]
	source *dagger.Directory,
	// +default=70
	minCoverage int,
) (string, error) {
	out, err := m.goBase(source).
		WithExec([]string{"go", "vet", "./..."}).
		WithExec([]string{"go", "test", "-race", "-coverprofile=/tmp/c.out", "./..."}).
		WithExec([]string{"sh", "-c", fmt.Sprintf(
			`pct=$(go tool cover -func=/tmp/c.out | awk '/^total:/ {gsub("%%","",$3); print int($3)}'); echo "coverage=$pct%%"; [ "$pct" -ge %d ]`,
			minCoverage)}).
		Stdout(ctx)
	return strings.TrimSpace(out), err
}

// Build returns the distroless, nonroot runtime image with the version baked in.
func (m *Promo) Build(
	// +defaultPath="/"
	// +ignore=[".git", "site", "terraform/**/.terraform"]
	source *dagger.Directory,
	// +default="dev"
	version string,
) *dagger.Container {
	bin := m.goBase(source).
		WithEnvVariable("CGO_ENABLED", "0").
		WithExec([]string{"go", "build", "-trimpath",
			"-ldflags", "-s -w -X main.version=" + version,
			"-o", "/out/promo-api", "."}).
		File("/out/promo-api")
	return dag.Container().
		From("gcr.io/distroless/static-debian12:nonroot").
		WithFile("/promo-api", bin).
		WithUser("nonroot:nonroot").
		WithExposedPort(8080).
		WithEntrypoint([]string{"/promo-api"})
}

// Scan runs Trivy over the repo: known CVEs in dependencies (SCA), leaked
// secrets, and misconfigurations in Dockerfile, Helm and Terraform (IaC).
func (m *Promo) Scan(
	ctx context.Context,
	// +defaultPath="/"
	// +ignore=[".git", "site", "terraform/**/.terraform"]
	source *dagger.Directory,
) (string, error) {
	out, err := dag.Container().
		From(trivyImage).
		WithMountedCache("/root/.cache/trivy", dag.CacheVolume("promo-trivy")).
		WithDirectory("/src", source).
		WithWorkdir("/src").
		// ci/ holds Dagger's generated SDK and its pinned deps. They never ship in the
		// image and cannot be bumped by hand without breaking the engine contract.
		WithExec([]string{"trivy", "fs", "--scanners", "vuln,secret,misconfig",
			"--skip-dirs", "ci", "--severity", "HIGH,CRITICAL", "--exit-code", "1", "."}).
		Stdout(ctx)
	return strings.TrimSpace(out), err
}

// Check is the whole gate: test, build, scan. Same thing CI runs.
func (m *Promo) Check(
	ctx context.Context,
	// +defaultPath="/"
	// +ignore=[".git", "site", "terraform/**/.terraform"]
	source *dagger.Directory,
) (string, error) {
	t, err := m.Test(ctx, source, 70)
	if err != nil {
		return "", fmt.Errorf("test: %w", err)
	}
	if _, err := m.Build(source, "check").Sync(ctx); err != nil {
		return "", fmt.Errorf("build: %w", err)
	}
	if _, err := m.Scan(ctx, source); err != nil {
		return "", fmt.Errorf("scan: %w", err)
	}
	return "test ok (" + t + "), build ok, scan ok", nil
}
