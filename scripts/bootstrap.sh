#!/usr/bin/env bash
# One command from nothing to a running pipeline on a local kind cluster.
# Needs: docker, kind, kubectl, terraform, git, and a GitHub token that can push to this repo.
set -euo pipefail

cd "$(dirname "$0")/.."
REPO_URL="${REPO_URL:-https://github.com/gerardrecinto/kargo-promotion}"
CTX="kind-kargo-promotion"

need() { command -v "$1" >/dev/null || { echo "missing: $1. Install it and rerun." >&2; exit 1; }; }
for t in docker kind kubectl terraform git; do need "$t"; done
docker info >/dev/null 2>&1 || { echo "docker is not running. Start Docker Desktop and rerun." >&2; exit 1; }

TOKEN="${GITHUB_TOKEN:-$(gh auth token 2>/dev/null || true)}"
[ -n "$TOKEN" ] || { echo "set GITHUB_TOKEN (contents:write on the repo) or run gh auth login." >&2; exit 1; }
USER_NAME="${GITHUB_USERNAME:-$(gh api user --jq .login 2>/dev/null || echo git)}"

if ! kind get clusters 2>/dev/null | grep -qx kargo-promotion; then
  kind create cluster --config kind/cluster.yaml --wait 120s
fi

terraform -chdir=terraform/addons init -input=false >/dev/null
terraform -chdir=terraform/addons apply -auto-approve -input=false

# Stage branches must exist before the first promotion (prod opens a PR into stage/prod).
seed=$(mktemp -d)
git init -q "$seed"
(
  cd "$seed"
  git checkout -q -b seed
  echo "Rendered manifests for this stage are written here by Kargo. Do not edit by hand." > README.md
  git add README.md
  git -c user.name=kargo-bootstrap -c user.email=kargo@localhost commit -q -m "seed stage branch"
  for s in dev staging prod; do
    if ! git ls-remote --exit-code --heads "https://${USER_NAME}:${TOKEN}@${REPO_URL#https://}" "stage/$s" >/dev/null 2>&1; then
      git push -q "https://${USER_NAME}:${TOKEN}@${REPO_URL#https://}" "seed:refs/heads/stage/$s"
    fi
  done
)
rm -rf "$seed"

kubectl --context "$CTX" apply -f kargo/00-project.yaml 2>&1 | grep -v "no matches for kind \"ProjectConfig\"" || true
kubectl --context "$CTX" -n promo-api create secret generic repo-creds \
  --from-literal=repoURL="$REPO_URL" --from-literal=username="$USER_NAME" --from-literal=password="$TOKEN" \
  --dry-run=client -o yaml | kubectl --context "$CTX" apply -f -
kubectl --context "$CTX" -n promo-api label secret repo-creds kargo.akuity.io/cred-type=git --overwrite
kubectl --context "$CTX" apply -f kargo/
kubectl --context "$CTX" apply -f argocd/
kubectl --context "$CTX" -n monitoring create configmap promo-api-dashboard --from-file=observability/dashboard.json \
  --dry-run=client -o yaml | kubectl --context "$CTX" apply -f -
kubectl --context "$CTX" -n monitoring label configmap promo-api-dashboard grafana_dashboard=1 --overwrite

cat <<MSG

Up. The GitHub token you passed sits in a Secret on this local cluster only. Use a repo-scoped token anywhere else.
  Kargo    http://localhost:31081   password: admin
  Argo CD  http://localhost:31080   admin / admin
  Grafana  http://localhost:31091   admin / admin
  dev, staging, prod apps on :32080, :32081, :32082
Tear down with: make down
MSG
