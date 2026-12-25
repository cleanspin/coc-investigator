# Points coc.compassrosesystems.com at GitHub Pages. Only this record is managed here.
# The token comes from .env.local: TF_VAR_hostinger_api_token=...
terraform {
  required_version = ">= 1.10"
  required_providers {
    hostinger = { source = "hostinger/hostinger", version = "~> 0.1.23" }
  }
}

variable "hostinger_api_token" {
  type      = string
  sensitive = true
}

provider "hostinger" {
  api_token = var.hostinger_api_token
}

resource "hostinger_dns_record" "coc" {
  zone  = "compassrosesystems.com"
  name  = "coc"
  type  = "CNAME"
  value = "cleanspin.github.io"
  ttl   = 300
}
