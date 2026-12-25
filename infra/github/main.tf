# Public repository and its GitHub Pages site.
# GITHUB_TOKEN comes from the environment: GITHUB_TOKEN=$(gh auth token) terraform apply
terraform {
  required_version = ">= 1.10"
  required_providers {
    github = { source = "integrations/github", version = "~> 6.13" }
  }
}

provider "github" {
  owner = "cleanspin"
}

variable "https_enforced" {
  description = "Leave unset until DNS points at Pages and the certificate exists; GitHub rejects even false before that."
  type        = bool
  default     = null
}

resource "github_repository" "app" {
  name                   = "coc-investigator"
  description            = "Call of Cthulhu 7e character creation roller with 3D dice"
  homepage_url           = "https://coc.compassrosesystems.com"
  visibility             = "public"
  has_issues             = true
  delete_branch_on_merge = true

  lifecycle {
    prevent_destroy = true
    ignore_changes  = [pages]
  }
}

resource "github_repository_pages" "app" {
  repository     = github_repository.app.name
  build_type     = "workflow"
  cname          = "coc.compassrosesystems.com"
  https_enforced = var.https_enforced
}
