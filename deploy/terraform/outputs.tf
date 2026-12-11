output "site_url" {
  value = "https://${var.domain}"
}

output "cloudfront_url" {
  description = "Direct CloudFront address (also serves the site)."
  value       = "https://${aws_cloudfront_distribution.site.domain_name}"
}

output "artifact_bucket" {
  value = aws_s3_bucket.artifacts.bucket
}

output "instance_id" {
  value = aws_instance.server.id
}

output "distribution_id" {
  description = "CloudFront distribution, invalidated after each deploy."
  value       = aws_cloudfront_distribution.site.id
}

output "deploy_role_arn" {
  description = "GitHub Actions role (AWS_DEPLOY_ROLE repo variable); null until github_repo is set."
  value       = local.github ? aws_iam_role.deploy[0].arn : null
}

output "contact_notify_enabled" {
  description = "Whether contact-form email is configured. The recipient address is not an output."
  value       = local.contact_notify
}
