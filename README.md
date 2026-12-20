**Live site: https://gerardrecinto.github.io/kargo-promotion/** (play the pipeline, see the recorded run, JD skill tree)

# kargo-promotion

Kargo promotes one change from dev to staging to prod on Argo CD. Prometheus decides if it may move on, and prod waits for a pull request. It runs on a laptop with kind, and every file here ran.

```
Go service ─ tag v* ─> GitHub Actions ─> signed multi-arch image on GHCR
                                              │
        config commit ───────┐                │
                             ▼                ▼
                        Kargo Warehouse ─> Freight (image tag + commit)
                                              │ auto
                                              ▼
   dev ── AnalysisRun: load test + Prometheus success ratio >= 0.95
     │ verified Freight only
     ▼ auto
   staging ── same checks
     │ verified Freight only
     ▼ manual: Kargo opens a PR into stage/prod, a person merges it
   prod ── same checks
```

Kargo renders the Helm chart per stage and commits the result to a `stage/<name>` branch. Argo CD syncs that branch. Git is the record of who shipped what.

## Run it

Needs Docker, kind, kubectl, terraform and a GitHub token that can push to your fork (`gh auth login` works).

```bash
git clone https://github.com/gerardrecinto/kargo-promotion && cd kargo-promotion
make up      # kind cluster, Argo CD, Kargo, Prometheus, Grafana, then the pipeline (several minutes the first time, mostly image pulls)
make status  # what each stage runs and whether it verified
```

Kargo is on http://localhost:31081 (password `admin`), Argo CD on :31080 (`admin` / `admin`), Grafana on :31091. These are the public demo passwords from the Kargo quickstart. Local kind only. To use your own fork, change the repo URL in `kargo/` and `argocd/`, since Kargo pushes to it.

No Docker or cluster? `make test` runs the Go tests and the manifest checks. `make check` runs test, build and scan in containers through Dagger.

## What is in here

| Path | What it is |
|---|---|
| `app/` | Go service with Prometheus metrics, race tests, distroless nonroot image, `ERROR_RATE` to fail on purpose |
| `deploy/` | Helm chart and one values file per stage |
| `kargo/` | Project, Warehouse, PromotionTask, AnalysisTemplate, three Stages |
| `argocd/` | ApplicationSet, one app per stage |
| `terraform/addons/` | Installs Argo CD, Kargo, Prometheus, Grafana (applied for real on kind) |
| `terraform/aws/` | ECR with immutable tags and a GitHub OIDC push role (validated in CI, not applied) |
| `ci/` | Dagger module: `test`, `build`, `scan`, `check` |
| `.github/workflows/` | `go-service.yml` reusable workflow, CI, CodeQL, Pages |
| `observability/` | Alert rules with promtool tests, Grafana dashboard |
| `tools/` | Python: manifest cross-checker, freight report |
| `scripts/` | `bootstrap.sh` |

The CI run covers tests with a coverage floor, golangci-lint with gosec, CodeQL for Go, Python and Actions, govulncheck, Trivy on the pushed image digest, gitleaks, cosign keyless signing, actionlint, shellcheck, `terraform validate`, kubeconform and promtool.

## What broke while I built it

Eight real failures on the way to a green run. The list with the fixes is on the site under "The real run". The two worth knowing: the first "bad change" demo passed because my chart ignored the error rate setting, so I wired it and re-ran. And a good build failed prod verification because `rate()[1m]` is NaN once traffic stops, so samples now land while the load test is still sending.

## Choices and what they cost

Kargo over Argo Rollouts alone: Rollouts shifts traffic inside one cluster, it does not move one artifact across environments. Kargo gives Freight, verified-only promotion and a Git record. It costs one more controller plus Postgres, and promotion logic lives in YAML steps. I would skip it for a single environment.

Rendered branches over editing `main`: each stage branch holds exactly what Argo CD applies, so a rollback is a revert of one commit and the diff in a PR is the real manifest diff. It costs a branch per stage and a render step that must stay deterministic.

PR gate over a Kargo button for prod: reviewers, approvals and branch protection already exist in GitHub. It costs a few minutes of latency. A button is faster but leaves the approval outside Git.

## Not covered, said plainly

- `terraform/aws` is validated, not applied. No AWS account is attached.
- ServiceNow change requests: the `snow-*` Kargo steps exist only on the Akuity Platform, so this repo uses a GitHub PR as the change request.
- Jenkins, GitLab CI, Artifactory, Java and central logging are in other repos, linked from the skill tree on the site.
- The Grafana dashboard loads and queries Prometheus. I did not screenshot it.
- Dagger runs here on Apple Silicon and in GitHub Actions. Other hosts untested.

MIT. Built by Gerard Recinto.
