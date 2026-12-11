terraform {
  required_version = ">= 1.6"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.6"
    }
  }

  # State is local for now (one operator). Move it to an S3 backend
  # (use_lockfile = true) before a second person or CI runs terraform.
}

provider "aws" {
  region  = var.region
  profile = var.aws_profile

  default_tags {
    tags = {
      Project   = "wine-map"
      ManagedBy = "terraform"
    }
  }
}
