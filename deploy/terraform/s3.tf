# Artifacts: releases/<sha>.tar.gz (server + web + content, from deploy/release.sh) and
# data/<version>/ (pipeline output, uploaded by deploy/upload-data.sh).
resource "aws_s3_bucket" "artifacts" {
  bucket_prefix = "${var.name}-artifacts-"
}

resource "aws_s3_bucket_public_access_block" "artifacts" {
  bucket                  = aws_s3_bucket.artifacts.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "artifacts" {
  bucket = aws_s3_bucket.artifacts.id
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "artifacts" {
  bucket = aws_s3_bucket.artifacts.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# Old release tarballs are only needed for rollback; keep 90 days.
resource "aws_s3_bucket_lifecycle_configuration" "artifacts" {
  bucket = aws_s3_bucket.artifacts.id
  rule {
    id     = "expire-old-releases"
    status = "Enabled"
    filter {
      prefix = "releases/"
    }
    expiration {
      days = 90
    }
  }
  # Contact messages are kept one year (stated in the privacy policy).
  # The email notifier, when enabled, is the bucket's only
  # aws_s3_bucket_notification (see contact_notify.tf).
  rule {
    id     = "expire-contact"
    status = "Enabled"
    filter {
      prefix = "contact/"
    }
    expiration {
      days = 365
    }
  }
}
