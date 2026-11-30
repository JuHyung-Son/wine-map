# GitHub Actions deploys with short-lived OIDC credentials (no stored keys).
# Created only once var.github_repo is set (see terraform.tfvars.example).
# The trust subject is the master branch. Jobs that set `environment:`
# receive a different subject (`<prefix>:environment:<name>`) and would not
# match this condition.
#
# This repo has GitHub's immutable OIDC subject enabled
# (GET /repos/JuHyung-Son/wine-map/actions/oidc/customization/sub ->
# use_immutable_subject: true), so the sub claim carries the owner and repo
# IDs: repo:<owner>@<owner_id>/<repo>@<repo_id>. The IDs stay fixed if the
# repo is renamed, and a new repo reusing the name cannot match.
locals {
  github            = var.github_repo != ""
  github_sub_prefix = "repo:JuHyung-Son@20140126/wine-map@1476513331"
}

# The account already has the GitHub OIDC provider (it is one per account and
# other projects use it), so read it instead of creating or owning it here.
data "aws_iam_openid_connect_provider" "github" {
  count = local.github ? 1 : 0
  url   = "https://token.actions.githubusercontent.com"
}

resource "aws_iam_role" "deploy" {
  count       = local.github ? 1 : 0
  name_prefix = "${var.name}-deploy-"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Federated = data.aws_iam_openid_connect_provider.github[0].arn }
      Action    = "sts:AssumeRoleWithWebIdentity"
      Condition = {
        StringEquals = {
          "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
          # master branch only. workflow_dispatch on any other ref must not match.
          "token.actions.githubusercontent.com:sub" = "${local.github_sub_prefix}:ref:refs/heads/master"
        }
      }
    }]
  })
}

resource "aws_iam_role_policy" "deploy" {
  count = local.github ? 1 : 0
  name  = "deploy"
  role  = aws_iam_role.deploy[0].id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "UploadRelease"
        Effect   = "Allow"
        Action   = ["s3:PutObject"]
        Resource = "${aws_s3_bucket.artifacts.arn}/releases/*"
      },
      {
        Sid    = "RunDeployOnServer"
        Effect = "Allow"
        Action = ["ssm:SendCommand"]
        Resource = [
          aws_instance.server.arn,
          "arn:aws:ssm:${var.region}::document/AWS-RunShellScript",
        ]
      },
      {
        Sid      = "ReadCommandResult"
        Effect   = "Allow"
        Action   = ["ssm:GetCommandInvocation", "ssm:ListCommandInvocations"]
        Resource = "*"
      },
      {
        Sid      = "InvalidateCdn"
        Effect   = "Allow"
        Action   = ["cloudfront:CreateInvalidation"]
        Resource = aws_cloudfront_distribution.site.arn
      },
    ]
  })
}
