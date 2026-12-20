# Same install the Kargo quickstart does, as code, plus Prometheus and Grafana.
# Order matters: Kargo needs cert-manager, verification needs Argo Rollouts CRDs.

resource "helm_release" "cert_manager" {
  name             = "cert-manager"
  repository       = "https://charts.jetstack.io"
  chart            = "cert-manager"
  version          = var.cert_manager_version
  namespace        = "cert-manager"
  create_namespace = true
  wait             = true
  set              = [{ name = "crds.enabled", value = "true" }]
}

resource "helm_release" "argocd" {
  name             = "argocd"
  repository       = "https://argoproj.github.io/argo-helm"
  chart            = "argo-cd"
  version          = var.argo_cd_chart_version
  namespace        = "argocd"
  create_namespace = true
  wait             = true
  values = [yamlencode({
    # admin / admin, from the Kargo quickstart. Local kind only.
    configs       = { secret = { argocdServerAdminPassword = "$2a$10$5vm8wXaSdbuff0m9l21JdevzXBzJFPCi8sy6OOnpZMAG.fOXL7jvO" } }
    dex           = { enabled = false }
    notifications = { enabled = false }
    server = {
      service   = { type = "NodePort", nodePortHttp = 31080 }
      extraArgs = ["--insecure"]
    }
  })]
}

resource "helm_release" "argo_rollouts" {
  name             = "argo-rollouts"
  repository       = "https://argoproj.github.io/argo-helm"
  chart            = "argo-rollouts"
  version          = var.argo_rollouts_chart_version
  namespace        = "argo-rollouts"
  create_namespace = true
  wait             = true
}

resource "helm_release" "kargo" {
  name             = "kargo"
  repository       = "oci://ghcr.io/akuity/kargo-charts"
  chart            = "kargo"
  version          = var.kargo_version
  namespace        = "kargo"
  create_namespace = true
  wait             = true
  timeout          = 600
  values = [yamlencode({
    api = {
      service = { type = "NodePort", nodePort = 31081 }
      tls     = { enabled = false }
      adminAccount = {
        # password: admin (quickstart value, local kind only)
        passwordHash    = "$pbkdf2-sha256$600000$Fc8fnFyUR9wjfx7Mu0BuEA$IIOU/KwMqEZuFpq0uAGwJTLTgrI0Ep8g7p.XRgId3Ks"
        tokenSigningKey = "iwishtowashmyirishwristwatch"
      }
    }
    database = { postgres = { password = "kargo" } }
    externalWebhooksServer = {
      service = { type = "NodePort", nodePort = 31082 }
      tls     = { enabled = false }
    }
  })]
  depends_on = [helm_release.cert_manager, helm_release.argocd, helm_release.argo_rollouts]
}

resource "helm_release" "prometheus" {
  name             = "prometheus"
  repository       = "https://prometheus-community.github.io/helm-charts"
  chart            = "prometheus"
  version          = var.prometheus_chart_version
  namespace        = "monitoring"
  create_namespace = true
  wait             = true
  values = [yamlencode({
    alertmanager             = { enabled = false }
    prometheus-pushgateway   = { enabled = false }
    prometheus-node-exporter = { enabled = false }
    kube-state-metrics       = { enabled = false }
    server = {
      global           = { scrape_interval = "15s" }
      service          = { type = "NodePort", nodePort = 31090 }
      persistentVolume = { enabled = false }
    }
  })]
}

resource "helm_release" "grafana" {
  name             = "grafana"
  repository       = "https://grafana.github.io/helm-charts"
  chart            = "grafana"
  version          = var.grafana_chart_version
  namespace        = "monitoring"
  create_namespace = true
  wait             = true
  values = [yamlencode({
    service       = { type = "NodePort", nodePort = 31091 }
    adminPassword = "admin"
    persistence   = { enabled = false }
    datasources = {
      "datasources.yaml" = {
        apiVersion = 1
        datasources = [{
          name      = "Prometheus"
          type      = "prometheus"
          url       = "http://prometheus-server.monitoring.svc"
          isDefault = true
        }]
      }
    }
    sidecar = { dashboards = { enabled = true, label = "grafana_dashboard" } }
  })]
  depends_on = [helm_release.prometheus]
}
