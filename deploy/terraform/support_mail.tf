# support@winegis.com. Inbound mail is received by SES in us-east-1 (SES has no
# email receiving in ap-northeast-2), stored in a private bucket, and forwarded
# by a Lambda to var.contact_notify_email through the ap-northeast-2 identity
# in contact_notify.tf. Outbound mail is the operator's Gmail "Send mail as"
# through the ap-northeast-2 SES SMTP endpoint, using the IAM user below.
#
# Everything here exists only when var.contact_notify_email is set, like
# contact_notify.tf. The SMTP access key is not created here, so its secret
# never enters Terraform state: deploy/ses-smtp-credentials.sh creates it.
#
# Only one receipt rule set can be active per region and account. This file
# activates its own set in us-east-1.

locals {
  support_address   = "support@${var.domain}"
  receive_region    = "us-east-1"
  inbound_prefix    = "inbound/"
  inbound_rule_set  = "${var.name}-inbound"
  inbound_rule      = "support"
  inbound_rule_arn  = "arn:aws:ses:${local.receive_region}:${data.aws_caller_identity.current.account_id}:receipt-rule-set/${local.inbound_rule_set}:receipt-rule/${local.inbound_rule}"
  ses_send_identity = local.contact_notify ? aws_ses_domain_identity.site[0].arn : null
}

data "aws_caller_identity" "current" {}

# Receiving needs the domain verified in the receiving region. Easy DKIM
# (SES v2) verifies it with three region-specific CNAMEs, so the
# ap-northeast-2 _amazonses TXT record stays untouched.
resource "aws_sesv2_email_identity" "receive" {
  count          = local.contact_notify ? 1 : 0
  provider       = aws.us_east_1
  email_identity = var.domain
}

resource "aws_route53_record" "receive_dkim" {
  count   = local.contact_notify ? 3 : 0
  zone_id = data.aws_route53_zone.site.zone_id
  name    = "${aws_sesv2_email_identity.receive[0].dkim_signing_attributes[0].tokens[count.index]}._domainkey.${var.domain}"
  type    = "CNAME"
  ttl     = 300
  records = ["${aws_sesv2_email_identity.receive[0].dkim_signing_attributes[0].tokens[count.index]}.dkim.amazonses.com"]
}

resource "aws_route53_record" "mx" {
  count   = local.contact_notify ? 1 : 0
  zone_id = data.aws_route53_zone.site.zone_id
  name    = var.domain
  type    = "MX"
  ttl     = 300
  records = ["10 inbound-smtp.${local.receive_region}.amazonaws.com"]
}

# Monitoring only. A rua address would publish where reports go; leave it out.
resource "aws_route53_record" "dmarc" {
  count   = local.contact_notify ? 1 : 0
  zone_id = data.aws_route53_zone.site.zone_id
  name    = "_dmarc.${var.domain}"
  type    = "TXT"
  ttl     = 300
  records = ["v=DMARC1; p=none;"]
}

resource "aws_s3_bucket" "inbound" {
  count         = local.contact_notify ? 1 : 0
  provider      = aws.us_east_1
  bucket_prefix = "${var.name}-inbound-mail-"
}

resource "aws_s3_bucket_public_access_block" "inbound" {
  count                   = local.contact_notify ? 1 : 0
  provider                = aws.us_east_1
  bucket                  = aws_s3_bucket.inbound[0].id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "inbound" {
  count    = local.contact_notify ? 1 : 0
  provider = aws.us_east_1
  bucket   = aws_s3_bucket.inbound[0].id
  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

# SES writes with the bucket default. SSE-KMS would also need a key policy for SES.
resource "aws_s3_bucket_server_side_encryption_configuration" "inbound" {
  count    = local.contact_notify ? 1 : 0
  provider = aws.us_east_1
  bucket   = aws_s3_bucket.inbound[0].id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# Raw messages are kept one year, the same as contact-form messages.
resource "aws_s3_bucket_lifecycle_configuration" "inbound" {
  count    = local.contact_notify ? 1 : 0
  provider = aws.us_east_1
  bucket   = aws_s3_bucket.inbound[0].id
  rule {
    id     = "expire-inbound"
    status = "Enabled"
    filter {
      prefix = local.inbound_prefix
    }
    expiration {
      days = 365
    }
  }
}

resource "aws_s3_bucket_policy" "inbound" {
  count    = local.contact_notify ? 1 : 0
  provider = aws.us_east_1
  bucket   = aws_s3_bucket.inbound[0].id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "AllowSESPuts"
      Effect    = "Allow"
      Principal = { Service = "ses.amazonaws.com" }
      Action    = "s3:PutObject"
      Resource  = "${aws_s3_bucket.inbound[0].arn}/${local.inbound_prefix}*"
      Condition = {
        StringEquals = {
          "AWS:SourceAccount" = data.aws_caller_identity.current.account_id
          "AWS:SourceArn"     = local.inbound_rule_arn
        }
      }
    }]
  })

  depends_on = [aws_s3_bucket_public_access_block.inbound]
}

data "archive_file" "support_forward" {
  count       = local.contact_notify ? 1 : 0
  type        = "zip"
  source_dir  = "${path.module}/support_forward"
  output_path = "${path.module}/support-forward.zip"
  excludes    = ["test_forward_build.py", "test_handler.py", "__pycache__", "**/__pycache__/**"]
}

resource "aws_cloudwatch_log_group" "support_forward" {
  count             = local.contact_notify ? 1 : 0
  provider          = aws.us_east_1
  name              = "/aws/lambda/${var.name}-support-forward"
  retention_in_days = 14
}

resource "aws_iam_role" "support_forward" {
  count       = local.contact_notify ? 1 : 0
  name_prefix = "${var.name}-support-fwd-"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy" "support_forward" {
  count = local.contact_notify ? 1 : 0
  name  = "support-forward"
  role  = aws_iam_role.support_forward[0].id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "ReadInboundMessages"
        Effect   = "Allow"
        Action   = ["s3:GetObject"]
        Resource = "${aws_s3_bucket.inbound[0].arn}/${local.inbound_prefix}*"
      },
      {
        Sid      = "ForwardFromSupport"
        Effect   = "Allow"
        Action   = ["ses:SendRawEmail"]
        Resource = local.ses_send_identity
        Condition = {
          StringEquals = {
            "ses:FromAddress" = local.support_address
          }
        }
      },
      {
        Sid      = "WriteLogs"
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = "${aws_cloudwatch_log_group.support_forward[0].arn}:*"
      },
    ]
  })
}

resource "aws_lambda_function" "support_forward" {
  count            = local.contact_notify ? 1 : 0
  provider         = aws.us_east_1
  function_name    = "${var.name}-support-forward"
  description      = "Forwards mail for support@ to the operator. The recipient is an environment variable."
  role             = aws_iam_role.support_forward[0].arn
  runtime          = "python3.12"
  handler          = "handler.handler"
  filename         = data.archive_file.support_forward[0].output_path
  source_code_hash = data.archive_file.support_forward[0].output_base64sha256
  # A received message can be up to 40 MB; it is parsed whole.
  timeout     = 60
  memory_size = 512

  environment {
    variables = {
      FORWARD_TO     = var.contact_notify_email
      SUPPORT_SENDER = local.support_address
      SEND_REGION    = var.region
      INBOUND_BUCKET = aws_s3_bucket.inbound[0].bucket
      INBOUND_PREFIX = local.inbound_prefix
    }
  }

  depends_on = [
    aws_cloudwatch_log_group.support_forward,
    aws_iam_role_policy.support_forward,
  ]
}

resource "aws_lambda_permission" "support_forward" {
  count          = local.contact_notify ? 1 : 0
  provider       = aws.us_east_1
  statement_id   = "AllowExecutionFromSES"
  action         = "lambda:InvokeFunction"
  function_name  = aws_lambda_function.support_forward[0].function_name
  principal      = "ses.amazonaws.com"
  source_account = data.aws_caller_identity.current.account_id
  source_arn     = local.inbound_rule_arn
}

resource "aws_ses_receipt_rule_set" "inbound" {
  count         = local.contact_notify ? 1 : 0
  provider      = aws.us_east_1
  rule_set_name = local.inbound_rule_set
}

# SES checks the bucket policy and the Lambda permission when the rule is created.
resource "aws_ses_receipt_rule" "support" {
  count         = local.contact_notify ? 1 : 0
  provider      = aws.us_east_1
  name          = local.inbound_rule
  rule_set_name = aws_ses_receipt_rule_set.inbound[0].rule_set_name
  recipients    = [local.support_address]
  enabled       = true
  scan_enabled  = true
  tls_policy    = "Optional"

  s3_action {
    bucket_name       = aws_s3_bucket.inbound[0].bucket
    object_key_prefix = local.inbound_prefix
    position          = 1
  }

  lambda_action {
    function_arn    = aws_lambda_function.support_forward[0].arn
    invocation_type = "Event"
    position        = 2
  }

  depends_on = [
    aws_s3_bucket_policy.inbound,
    aws_lambda_permission.support_forward,
  ]
}

resource "aws_ses_active_receipt_rule_set" "inbound" {
  count         = local.contact_notify ? 1 : 0
  provider      = aws.us_east_1
  rule_set_name = aws_ses_receipt_rule_set.inbound[0].rule_set_name

  depends_on = [aws_ses_receipt_rule.support]
}

# Gmail "Send mail as" support@ through email-smtp.ap-northeast-2.amazonaws.com.
# The access key and SMTP password are made by deploy/ses-smtp-credentials.sh.
resource "aws_iam_user" "ses_smtp" {
  count = local.contact_notify ? 1 : 0
  name  = "${var.name}-ses-smtp"
}

resource "aws_iam_user_policy" "ses_smtp" {
  count = local.contact_notify ? 1 : 0
  name  = "send-as-support"
  user  = aws_iam_user.ses_smtp[0].name
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid      = "SendAsSupport"
      Effect   = "Allow"
      Action   = ["ses:SendRawEmail"]
      Resource = local.ses_send_identity
      Condition = {
        StringEquals = {
          "ses:FromAddress" = local.support_address
        }
      }
    }]
  })
}
