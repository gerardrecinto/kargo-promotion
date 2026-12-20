variable "kube_context" {
  type        = string
  default     = "kind-kargo-promotion"
  description = "kubectl context of the cluster to install into. Local kind only: the admin passwords below are the public ones from the Kargo quickstart."
}

variable "cert_manager_version" {
  type    = string
  default = "1.21.2"
}

variable "argo_cd_chart_version" {
  type    = string
  default = "10.10.5"
}

variable "argo_rollouts_chart_version" {
  type    = string
  default = "2.43.8"
}

variable "kargo_version" {
  type    = string
  default = "1.12.10"
}

variable "prometheus_chart_version" {
  type    = string
  default = "31.3.1"
}

variable "grafana_chart_version" {
  type    = string
  default = "10.5.15"
}
