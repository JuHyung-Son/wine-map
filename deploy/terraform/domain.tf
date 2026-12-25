# winegis.com: registered in Route 53 (the registrar created the hosted zone,
# so it is read here, not managed). CloudFront needs its certificate in
# us-east-1. www redirects to the apex.

provider "aws" {
  alias   = "us_east_1"
  region  = "us-east-1"
  profile = var.aws_profile

  default_tags {
    tags = {
      Project   = "wine-map"
      ManagedBy = "terraform"
    }
  }
}

locals {
  www     = "www.${var.domain}"
  aliases = [var.domain, local.www]
}

data "aws_route53_zone" "site" {
  name         = var.domain
  private_zone = false
}

resource "aws_acm_certificate" "site" {
  provider                  = aws.us_east_1
  domain_name               = var.domain
  subject_alternative_names = [local.www]
  validation_method         = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_route53_record" "cert_validation" {
  for_each = {
    for o in aws_acm_certificate.site.domain_validation_options : o.domain_name => {
      name   = o.resource_record_name
      type   = o.resource_record_type
      record = o.resource_record_value
    }
  }
  zone_id         = data.aws_route53_zone.site.zone_id
  name            = each.value.name
  type            = each.value.type
  records         = [each.value.record]
  ttl             = 300
  allow_overwrite = true
}

resource "aws_acm_certificate_validation" "site" {
  provider                = aws.us_east_1
  certificate_arn         = aws_acm_certificate.site.arn
  validation_record_fqdns = [for r in aws_route53_record.cert_validation : r.fqdn]
}

# www.winegis.com/... -> https://winegis.com/... (301), at the edge. Attached to
# the default cache behavior only (cloudfront.tf).
resource "aws_cloudfront_function" "www_redirect" {
  name    = "${var.name}-www-redirect"
  runtime = "cloudfront-js-2.0"
  comment = "www to apex"
  publish = true
  code    = <<-EOF
    function handler(event) {
      var req = event.request;
      if (req.headers.host && req.headers.host.value === "${local.www}") {
        var qs = Object.keys(req.querystring).map(function (k) {
          var v = req.querystring[k];
          return v.value === "" ? k : k + "=" + v.value;
        }).join("&");
        return {
          statusCode: 301,
          statusDescription: "Moved Permanently",
          headers: { location: { value: "https://${var.domain}" + req.uri + (qs ? "?" + qs : "") } },
        };
      }
      return req;
    }
  EOF
}

resource "aws_route53_record" "site" {
  for_each = { for p in setproduct(local.aliases, ["A", "AAAA"]) : "${p[0]}-${p[1]}" => { name = p[0], type = p[1] } }
  zone_id  = data.aws_route53_zone.site.zone_id
  name     = each.value.name
  type     = each.value.type

  alias {
    name                   = aws_cloudfront_distribution.site.domain_name
    zone_id                = aws_cloudfront_distribution.site.hosted_zone_id
    evaluate_target_health = false
  }
}

# Google Search Console domain ownership. The token is public by design (it is
# published in DNS); more verification values can be appended to the list.
# Route 53 keeps one TXT record set per name, so the apex SPF for support@
# (support_mail.tf) lives here too. Removing the Google value unverifies the
# Search Console property.
resource "aws_route53_record" "apex_txt" {
  zone_id = data.aws_route53_zone.site.zone_id
  name    = var.domain
  type    = "TXT"
  ttl     = 300
  records = concat(
    ["google-site-verification=xWkDfrmjB4ztVYuzsZXDukcEE9VJMbqsFL5cBzCvKuI"],
    local.contact_notify ? ["v=spf1 include:amazonses.com ~all"] : [],
  )
}
