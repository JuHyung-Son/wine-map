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

output "ses_smtp_user" {
  description = "IAM user for Gmail Send-as support@ (deploy/ses-smtp-credentials.sh); null until contact_notify_email is set."
  value       = local.contact_notify ? aws_iam_user.ses_smtp[0].name : null
}

output "inbound_mail_bucket" {
  description = "us-east-1 bucket with raw mail received for support@ (inbound/<SES message id>)."
  value       = local.contact_notify ? aws_s3_bucket.inbound[0].bucket : null
}

output "alerts_topic_arn" {
  description = "SNS topic for the server and health-check alarms. The CloudFront alarm uses a topic of the same name in us-east-1."
  value       = aws_sns_topic.alerts.arn
}

output "health_check_function" {
  description = "Lambda that probes the site every 5 minutes."
  value       = aws_lambda_function.health_check.function_name
}
