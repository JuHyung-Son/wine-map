# Alerts when the site, the billing config, or the server is unhealthy.
# CloudFront publishes metrics only in us-east-1 and an alarm can notify only a
# topic in its own region, hence one topic (and one confirmation email) per
# region.

locals {
  health_namespace = "WineGIS/Health"
}

resource "aws_sns_topic" "alerts" {
  name = "${var.name}-alerts"
}

resource "aws_sns_topic" "alerts_us_east_1" {
  provider = aws.us_east_1
  name     = "${var.name}-alerts"
}

resource "aws_sns_topic_subscription" "alerts" {
  count     = local.contact_notify ? 1 : 0
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.contact_notify_email
}

resource "aws_sns_topic_subscription" "alerts_us_east_1" {
  provider  = aws.us_east_1
  count     = local.contact_notify ? 1 : 0
  topic_arn = aws_sns_topic.alerts_us_east_1.arn
  protocol  = "email"
  endpoint  = var.contact_notify_email
}

# Both EC2 alarms keep the default treat_missing_data ("missing"): a stopped
# instance must not send a false OK. The health check catches that case.
resource "aws_cloudwatch_metric_alarm" "server_status" {
  alarm_name          = "${var.name}-server-status"
  alarm_description   = "The EC2 server failed its system or instance status check for 2 minutes. EC2 auto recovery handles system failures; an instance failure may need a reboot."
  namespace           = "AWS/EC2"
  metric_name         = "StatusCheckFailed"
  dimensions          = { InstanceId = aws_instance.server.id }
  statistic           = "Maximum"
  comparison_operator = "GreaterThanOrEqualToThreshold"
  threshold           = 1
  period              = 60
  evaluation_periods  = 2
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "server_cpu" {
  alarm_name          = "${var.name}-server-cpu"
  alarm_description   = "The EC2 server averaged over 85% CPU for 10 minutes. Expect slow responses; check for a traffic spike or a stuck process."
  namespace           = "AWS/EC2"
  metric_name         = "CPUUtilization"
  dimensions          = { InstanceId = aws_instance.server.id }
  statistic           = "Average"
  comparison_operator = "GreaterThanThreshold"
  threshold           = 85
  period              = 300
  evaluation_periods  = 2
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "cloudfront_5xx" {
  provider            = aws.us_east_1
  alarm_name          = "${var.name}-cloudfront-5xx"
  alarm_description   = "Over 5% of CloudFront requests returned a 5xx for 15 minutes. Check the server and the tile origins."
  namespace           = "AWS/CloudFront"
  metric_name         = "5xxErrorRate"
  dimensions          = { DistributionId = aws_cloudfront_distribution.site.id, Region = "Global" }
  statistic           = "Average"
  comparison_operator = "GreaterThanThreshold"
  threshold           = 5
  period              = 300
  evaluation_periods  = 3
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts_us_east_1.arn]
  ok_actions          = [aws_sns_topic.alerts_us_east_1.arn]
}

resource "aws_cloudwatch_metric_alarm" "health_check" {
  alarm_name          = "${var.name}-health-check"
  alarm_description   = "https://${var.domain} failed a check (/api/version, /business, or billing enabled in /api/billing/config) for 10 minutes, or the checker stopped reporting. The failed path is in the log group ${aws_cloudwatch_log_group.health_check.name}."
  namespace           = local.health_namespace
  metric_name         = "Failures"
  statistic           = "Maximum"
  comparison_operator = "GreaterThanOrEqualToThreshold"
  threshold           = 1
  period              = 300
  evaluation_periods  = 2
  treat_missing_data  = "breaching" # a dead checker must alert too
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}

data "archive_file" "health_check" {
  type        = "zip"
  source_dir  = "${path.module}/health_check"
  output_path = "${path.module}/health-check.zip"
  excludes    = ["test_handler.py", "__pycache__", "**/__pycache__/**"]
}

resource "aws_cloudwatch_log_group" "health_check" {
  name              = "/aws/lambda/${var.name}-health-check"
  retention_in_days = 14
}

resource "aws_iam_role" "health_check" {
  name_prefix = "${var.name}-health-check-"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy" "health_check" {
  name = "health-check"
  role = aws_iam_role.health_check.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "PublishHealthMetric"
        Effect   = "Allow"
        Action   = ["cloudwatch:PutMetricData"]
        Resource = "*" # the action has no resource-level permissions
        Condition = {
          StringEquals = {
            "cloudwatch:namespace" = local.health_namespace
          }
        }
      },
      {
        Sid      = "WriteLogs"
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = "${aws_cloudwatch_log_group.health_check.arn}:*"
      },
    ]
  })
}

resource "aws_lambda_function" "health_check" {
  function_name    = "${var.name}-health-check"
  description      = "Probes the public site and publishes the number of failed checks."
  role             = aws_iam_role.health_check.arn
  runtime          = "python3.12"
  handler          = "handler.handler"
  filename         = data.archive_file.health_check.output_path
  source_code_hash = data.archive_file.health_check.output_base64sha256
  timeout          = 10
  memory_size      = 128

  environment {
    variables = {
      SITE_HOST        = var.domain
      METRIC_NAMESPACE = local.health_namespace
    }
  }

  depends_on = [
    aws_cloudwatch_log_group.health_check,
    aws_iam_role_policy.health_check,
  ]
}

resource "aws_cloudwatch_event_rule" "health_check" {
  name                = "${var.name}-health-check"
  description         = "Runs the site health check."
  schedule_expression = "rate(5 minutes)"
}

resource "aws_cloudwatch_event_target" "health_check" {
  rule = aws_cloudwatch_event_rule.health_check.name
  arn  = aws_lambda_function.health_check.arn
}

resource "aws_lambda_permission" "health_check" {
  statement_id  = "AllowExecutionFromEventBridge"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.health_check.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.health_check.arn
}
