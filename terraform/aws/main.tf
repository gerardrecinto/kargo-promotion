# Where the image lives in a real AWS account, and how CI pushes to it without a stored key.
# Validated in CI (terraform validate). Not applied: no AWS account is attached to this repo.
terraform {
  required_version = ">= 1.5"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.0" }
  }
}

variable "github_repo" {
  type    = string
  default = "gerardrecinto/kargo-promotion"
}

variable "region" {
  type    = string
  default = "us-west-2"
}

provider "aws" {
  region = var.region
}

resource "aws_ecr_repository" "promo_api" {
  name                 = "promo-api"
  image_tag_mutability = "IMMUTABLE" # a tag Kargo has seen can never change underneath it

  image_scanning_configuration {
    scan_on_push = true
  }

  encryption_configuration {
    encryption_type = "KMS"
  }
}

resource "aws_ecr_lifecycle_policy" "promo_api" {
  repository = aws_ecr_repository.promo_api.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep the last 50 images"
      selection    = { tagStatus = "any", countType = "imageCountMoreThan", countNumber = 50 }
      action       = { type = "expire" }
    }]
  })
}

data "aws_iam_openid_connect_provider" "github" {
  url = "https://token.actions.githubusercontent.com"
}

data "aws_iam_policy_document" "trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [data.aws_iam_openid_connect_provider.github.arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    condition {
      test     = "StringLike"
      variable = "token.actions.githubusercontent.com:sub"
      values   = ["repo:${var.github_repo}:ref:refs/tags/v*"] # only release tags can push
    }
  }
}

resource "aws_iam_role" "ci_push" {
  name               = "promo-api-ci-push"
  assume_role_policy = data.aws_iam_policy_document.trust.json
}

data "aws_iam_policy_document" "push" {
  statement {
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }
  statement {
    actions = [
      "ecr:BatchCheckLayerAvailability", "ecr:InitiateLayerUpload", "ecr:UploadLayerPart",
      "ecr:CompleteLayerUpload", "ecr:PutImage",
    ]
    resources = [aws_ecr_repository.promo_api.arn]
  }
}

resource "aws_iam_role_policy" "push" {
  role   = aws_iam_role.ci_push.id
  policy = data.aws_iam_policy_document.push.json
}

output "repository_url" {
  value = aws_ecr_repository.promo_api.repository_url
}
