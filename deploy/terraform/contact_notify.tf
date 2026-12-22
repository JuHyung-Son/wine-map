# Contact-form and onboarding email. The spool timer and the S3 contact/
# objects stay as they are; S3 remains the record. These resources exist only
# when var.contact_notify_email is set. An empty value leaves the bucket, the
# instance, and DNS otherwise untouched.
#
# aws_s3_bucket_notification.contact is the only notification resource for the
# artifacts bucket. A bucket can have only one, so any further notification
# has to be added to that resource.

locals {
  # count/for_each cannot take a sensitive value. The flag reveals only that
  # an address was supplied, not the address.
  contact_notify    = nonsensitive(var.contact_notify_email) != ""
  contact_sender    = "no-reply@${var.domain}"
  contact_mail_from = "bounce.${var.domain}"
}

resource "aws_ses_domain_identity" "site" {
  count  = local.contact_notify ? 1 : 0
  domain = var.domain
}

resource "aws_ses_domain_dkim" "site" {
  count  = local.contact_notify ? 1 : 0
  domain = aws_ses_domain_identity.site[0].domain
}

# Domain verification TXT. Easy DKIM uses the three CNAMEs below. The apex TXT
# record (Search Console) is a different name and stays as it is.
resource "aws_route53_record" "ses_verification" {
  count   = local.contact_notify ? 1 : 0
  zone_id = data.aws_route53_zone.site.zone_id
  name    = "_amazonses.${var.domain}"
  type    = "TXT"
  ttl     = 300
  records = [aws_ses_domain_identity.site[0].verification_token]
}

resource "aws_route53_record" "ses_dkim" {
  count   = local.contact_notify ? 3 : 0
  zone_id = data.aws_route53_zone.site.zone_id
  name    = "${aws_ses_domain_dkim.site[0].dkim_tokens[count.index]}._domainkey.${var.domain}"
  type    = "CNAME"
  ttl     = 300
  records = ["${aws_ses_domain_dkim.site[0].dkim_tokens[count.index]}.dkim.amazonses.com"]
}

# MAIL FROM can be set only after the domain identity is verified.
resource "aws_ses_domain_identity_verification" "site" {
  count  = local.contact_notify ? 1 : 0
  domain = aws_ses_domain_identity.site[0].id

  depends_on = [aws_route53_record.ses_verification]

  timeouts {
    create = "15m"
  }
}

resource "aws_ses_domain_mail_from" "site" {
  count                  = local.contact_notify ? 1 : 0
  domain                 = aws_ses_domain_identity.site[0].domain
  mail_from_domain       = local.contact_mail_from
  behavior_on_mx_failure = "UseDefaultValue"

  depends_on = [aws_ses_domain_identity_verification.site]
}

resource "aws_route53_record" "ses_mail_from_mx" {
  count   = local.contact_notify ? 1 : 0
  zone_id = data.aws_route53_zone.site.zone_id
  name    = local.contact_mail_from
  type    = "MX"
  ttl     = 300
  records = ["10 feedback-smtp.${var.region}.amazonses.com"]
}

resource "aws_route53_record" "ses_mail_from_spf" {
  count   = local.contact_notify ? 1 : 0
  zone_id = data.aws_route53_zone.site.zone_id
  name    = local.contact_mail_from
  type    = "TXT"
  ttl     = 300
  records = ["v=spf1 include:amazonses.com ~all"]
}

# Sandbox sending needs the recipient verified. Creating this identity makes
# SES send one verification message. The address stays in Terraform state and
# the Lambda environment, not in the repository.
resource "aws_ses_email_identity" "contact_notify" {
  count = local.contact_notify ? 1 : 0
  email = var.contact_notify_email
}

data "archive_file" "contact_notify" {
  count       = local.contact_notify ? 1 : 0
  type        = "zip"
  source_dir  = "${path.module}/contact_notify"
  output_path = "${path.module}/contact-notify.zip"
  excludes    = ["test_email_build.py", "test_handler.py", "__pycache__", "**/__pycache__/**"]
}

resource "aws_cloudwatch_log_group" "contact_notify" {
  count             = local.contact_notify ? 1 : 0
  name              = "/aws/lambda/${var.name}-contact-notify"
  retention_in_days = 14
}

resource "aws_iam_role" "contact_notify" {
  count       = local.contact_notify ? 1 : 0
  name_prefix = "${var.name}-contact-notify-"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy" "contact_notify" {
  count = local.contact_notify ? 1 : 0
  name  = "contact-notify"
  role  = aws_iam_role.contact_notify[0].id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "ReadContactMessages"
        Effect   = "Allow"
        Action   = ["s3:GetObject"]
        Resource = "${aws_s3_bucket.artifacts.arn}/contact/*"
      },
      {
        Sid      = "SendFromDomain"
        Effect   = "Allow"
        Action   = ["ses:SendEmail", "ses:SendRawEmail"]
        Resource = aws_ses_domain_identity.site[0].arn
        Condition = {
          StringEquals = {
            "ses:FromAddress" = local.contact_sender
          }
        }
      },
      {
        Sid      = "WriteLogs"
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = "${aws_cloudwatch_log_group.contact_notify[0].arn}:*"
      },
    ]
  })
}

resource "aws_lambda_function" "contact_notify" {
  count            = local.contact_notify ? 1 : 0
  function_name    = "${var.name}-contact-notify"
  description      = "Emails spooled contact and onboarding messages. The recipient depends on the kind."
  role             = aws_iam_role.contact_notify[0].arn
  runtime          = "python3.12"
  handler          = "handler.handler"
  filename         = data.archive_file.contact_notify[0].output_path
  source_code_hash = data.archive_file.contact_notify[0].output_base64sha256
  timeout          = 15
  memory_size      = 128

  environment {
    variables = {
      CONTACT_NOTIFY_EMAIL = var.contact_notify_email
      SES_SENDER           = local.contact_sender
      SUPPORT_EMAIL        = local.support_address
    }
  }

  depends_on = [
    aws_cloudwatch_log_group.contact_notify,
    aws_iam_role_policy.contact_notify,
  ]
}

resource "aws_lambda_permission" "contact_notify" {
  count         = local.contact_notify ? 1 : 0
  statement_id  = "AllowExecutionFromContactBucket"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.contact_notify[0].function_name
  principal     = "s3.amazonaws.com"
  source_arn    = aws_s3_bucket.artifacts.arn
}

resource "aws_s3_bucket_notification" "contact" {
  count  = local.contact_notify ? 1 : 0
  bucket = aws_s3_bucket.artifacts.id

  lambda_function {
    lambda_function_arn = aws_lambda_function.contact_notify[0].arn
    events              = ["s3:ObjectCreated:*"]
    filter_prefix       = "contact/"
    filter_suffix       = ".json"
  }

  depends_on = [aws_lambda_permission.contact_notify]
}
