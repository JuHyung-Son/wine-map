variable "region" {
  description = "AWS region of the server and the artifact bucket."
  type        = string
  default     = "ap-northeast-2"
}

variable "aws_profile" {
  description = "Local AWS CLI profile used to run terraform."
  type        = string
  default     = "sonju0427"
}

variable "name" {
  description = "Prefix of resource names."
  type        = string
  default     = "wine-map"
}

variable "instance_type" {
  description = "Graviton instance for the Go server (arm64 build)."
  type        = string
  default     = "t4g.small"
}

variable "root_volume_gb" {
  description = "Root volume: OS + releases + pipeline data + shared map tile cache."
  type        = number
  default     = 100
}

variable "availability_zone" {
  description = "AZ of the default-VPC subnet the instance runs in."
  type        = string
  default     = "ap-northeast-2a"
}

variable "github_repo" {
  description = "owner/name of the private GitHub repo allowed to deploy from master. Example: JuHyung-Son/wine-map (deploy/terraform/terraform.tfvars.example). Empty: no GitHub deploy role yet."
  type        = string
  default     = ""
}

variable "price_class" {
  description = "CloudFront edges. PriceClass_All adds Australia, New Zealand and South America to PriceClass_200."
  type        = string
  default     = "PriceClass_All"
}

variable "tiles_worker_domain" {
  description = "Host of the Cloudflare tile Worker (deploy/cloudflare-tiles) that CloudFront uses as origin of /tiles/*. Example: winemap-tiles.<subdomain>.workers.dev. Empty: every tile comes from the server."
  type        = string
  default     = ""

  validation {
    condition     = can(regex("^([a-z0-9]([a-z0-9-]*[a-z0-9])?([.][a-z0-9]([a-z0-9-]*[a-z0-9])?)+)?$", var.tiles_worker_domain))
    error_message = "Use a lowercase host name without scheme, port or path, or an empty string."
  }
}

variable "tiles_worker_path_prefix" {
  description = "Prefix of the archives and the elevation grid in R2, as uploaded by deploy/upload-r2.sh: /current for the latest data, or a data version such as /v/20261222-0900. Empty: the unversioned ones. Used only with tiles_worker_domain."
  type        = string
  default     = ""

  validation {
    condition     = can(regex("^(/current|/v/[A-Za-z0-9][A-Za-z0-9._-]{0,63})?$", var.tiles_worker_path_prefix))
    error_message = "Use /current or /v/<data version> without a trailing slash, or an empty string."
  }
}

variable "domain" {
  description = "Site domain (Route 53 hosted zone of the same name must exist)."
  type        = string
  default     = "winegis.com"
}

variable "contact_notify_email" {
  description = "Operator inbox for contact-form mail and for mail forwarded from support@ (support_mail.tf). Sensitive. Empty skips the SES identities, Lambdas, S3 notification, support@ receiving, MX/SPF/DMARC records, and the SMTP user. Pass it as TF_VAR_contact_notify_email at apply time. Do not commit a real address."
  type        = string
  sensitive   = true
  default     = ""
}
