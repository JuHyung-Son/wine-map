# The Go server sets Cache-Control on every cacheable response, so CloudFront
# follows the origin: HTML no-cache, hashed assets immutable, most of the API and
# /data/*.geojson 5 min, /api/us-vineyards and /tiles/* 1 day, /ign/wmts and
# /ign/tms 7 days, /ign/maps/* 30 days.
data "aws_cloudfront_cache_policy" "origin_headers_qs" {
  name = "UseOriginCacheControlHeaders-QueryStrings"
}

data "aws_cloudfront_cache_policy" "disabled" {
  name = "Managed-CachingDisabled"
}

data "aws_cloudfront_origin_request_policy" "all_viewer" {
  name = "Managed-AllViewerExceptHostHeader"
}

locals {
  # Everything under these paths is the same for every visitor and ignores the
  # query string. HTML never lives here, so it stays on the default behavior.
  shared_paths = ["/tiles/*", "/ign/*", "/data/*", "/assets/*", "/fonts/*"]

  # Opt-in: every /tiles/* path from the Cloudflare Worker (deploy/cloudflare-tiles),
  # slope and aspect included. The Worker renders those from dem/*.bin in R2, so
  # upload the elevation grid (deploy/upload-r2.sh) before setting the domain.
  tiles_worker = var.tiles_worker_domain != ""
  shared_behaviors = [
    for path in local.shared_paths : { path = path, origin = local.tiles_worker && path == "/tiles/*" ? "tiles-worker" : "server" }
  ]
}

# Like the managed UseOriginCacheControlHeaders policies, but without cookies,
# Host and Origin in the cache key. Those policies key on every cookie, so each
# visitor with an analytics cookie would get a private copy of every tile.
# A response without Cache-Control is not cached (default_ttl = 0).
resource "aws_cloudfront_cache_policy" "shared" {
  for_each = {
    path  = { query_strings = "none", comment = "Origin Cache-Control, keyed by path only" }
    query = { query_strings = "all", comment = "Origin Cache-Control, keyed by path and query string" }
  }

  name        = "${var.name}-shared-${each.key}"
  comment     = each.value.comment
  min_ttl     = 0
  default_ttl = 0
  max_ttl     = 31536000

  parameters_in_cache_key_and_forwarded_to_origin {
    enable_accept_encoding_gzip   = true
    enable_accept_encoding_brotli = true

    cookies_config {
      cookie_behavior = "none"
    }
    headers_config {
      header_behavior = "none"
    }
    query_strings_config {
      query_string_behavior = each.value.query_strings
    }
  }
}

resource "aws_cloudfront_distribution" "site" {
  enabled         = true
  comment         = var.name
  is_ipv6_enabled = true
  http_version    = "http2and3"
  price_class     = var.price_class

  origin {
    origin_id   = "server"
    domain_name = aws_eip.server.public_dns

    custom_origin_config {
      http_port              = 8090
      https_port             = 443
      origin_protocol_policy = "http-only"
      origin_ssl_protocols   = ["TLSv1.2"]
      origin_read_timeout    = 30
    }

    # Misses from every edge meet in the origin's region before reaching the
    # single server.
    origin_shield {
      enabled              = true
      origin_shield_region = var.region
    }
  }

  # The shared "path" cache policy does not forward the viewer's Host, so
  # CloudFront sends this domain name, which workers.dev routes by.
  dynamic "origin" {
    for_each = local.tiles_worker ? [var.tiles_worker_domain] : []
    content {
      origin_id   = "tiles-worker"
      domain_name = origin.value
      origin_path = var.tiles_worker_path_prefix

      custom_origin_config {
        http_port              = 80
        https_port             = 443
        origin_protocol_policy = "https-only"
        origin_ssl_protocols   = ["TLSv1.2"]
        origin_read_timeout    = 30
      }

      # Relative tile.json URLs and no immutable responses: visitors do not see
      # the version prefix (PROXIED in deploy/cloudflare-tiles/src/index.ts).
      custom_header {
        name  = "X-Winemap-Proxied"
        value = "1"
      }
    }
  }

  default_cache_behavior {
    target_origin_id       = "server"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true
    cache_policy_id        = data.aws_cloudfront_cache_policy.origin_headers_qs.id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.www_redirect.arn
    }
  }

  # Country-dependent responses must never be shared between visitors.
  ordered_cache_behavior {
    path_pattern             = "/api/locale"
    target_origin_id         = "server"
    viewer_protocol_policy   = "https-only"
    allowed_methods          = ["GET", "HEAD", "OPTIONS"]
    cached_methods           = ["GET", "HEAD"]
    cache_policy_id          = data.aws_cloudfront_cache_policy.disabled.id
    origin_request_policy_id = aws_cloudfront_origin_request_policy.locale.id
  }

  # The contact form: POST allowed, never cached.
  ordered_cache_behavior {
    path_pattern             = "/api/contact"
    target_origin_id         = "server"
    viewer_protocol_policy   = "https-only"
    allowed_methods          = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods           = ["GET", "HEAD"]
    cache_policy_id          = data.aws_cloudfront_cache_policy.disabled.id
    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.all_viewer.id
  }

  # Paddle webhooks: POST allowed, never cached.
  ordered_cache_behavior {
    path_pattern             = "/api/paddle/webhook"
    target_origin_id         = "server"
    viewer_protocol_policy   = "https-only"
    allowed_methods          = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods           = ["GET", "HEAD"]
    cache_policy_id          = data.aws_cloudfront_cache_policy.disabled.id
    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.all_viewer.id
  }

  # Customer page setup and edits: POST and PUT allowed, never cached.
  ordered_cache_behavior {
    path_pattern             = "/api/onboarding*"
    target_origin_id         = "server"
    viewer_protocol_policy   = "https-only"
    allowed_methods          = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods           = ["GET", "HEAD"]
    cache_policy_id          = data.aws_cloudfront_cache_policy.disabled.id
    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.all_viewer.id
  }

  ordered_cache_behavior {
    path_pattern             = "/api/shares*"
    target_origin_id         = "server"
    viewer_protocol_policy   = "https-only"
    allowed_methods          = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods           = ["GET", "HEAD"]
    cache_policy_id          = data.aws_cloudfront_cache_policy.disabled.id
    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.all_viewer.id
  }

  # Public read-only API: responses depend on the path and query string only.
  # Must stay after the uncached /api/ paths above (first match wins).
  ordered_cache_behavior {
    path_pattern           = "/api/*"
    target_origin_id       = "server"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true
    cache_policy_id        = aws_cloudfront_cache_policy.shared["query"].id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.www_redirect.arn
    }
  }

  dynamic "ordered_cache_behavior" {
    for_each = local.shared_behaviors
    content {
      path_pattern           = ordered_cache_behavior.value.path
      target_origin_id       = ordered_cache_behavior.value.origin
      viewer_protocol_policy = "redirect-to-https"
      allowed_methods        = ["GET", "HEAD"]
      cached_methods         = ["GET", "HEAD"]
      compress               = true
      cache_policy_id        = aws_cloudfront_cache_policy.shared["path"].id

      function_association {
        event_type   = "viewer-request"
        function_arn = aws_cloudfront_function.www_redirect.arn
      }
    }
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  # winegis.com + www (domain.tf)
  aliases = local.aliases
  viewer_certificate {
    acm_certificate_arn      = aws_acm_certificate_validation.site.certificate_arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }
}

# Only the first-visit language lookup needs geolocation. Do not forward IPs,
# cookies, or country headers on the shared map/tile cache behaviors.
resource "aws_cloudfront_origin_request_policy" "locale" {
  name = "${var.name}-locale"
  cookies_config {
    cookie_behavior = "none"
  }
  query_strings_config {
    query_string_behavior = "none"
  }
  headers_config {
    header_behavior = "whitelist"
    headers {
      items = ["CloudFront-Viewer-Country"]
    }
  }
}
