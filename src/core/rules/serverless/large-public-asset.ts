import type { Rule } from '../../types.js';

const MEDIA_EXT_PATTERN = /\.(?:mp4|mov|webm|avi|mkv|wav|mp3|flac|png|jpe?g|tiff|bmp|gif|pdf|zip)$/i;

export const serverlessLargePublicAsset: Rule = {
  id: 'serverless/large-public-asset',
  title: 'Oversized static media committed inside public/',
  category: 'serverless',
  defaultSeverity: 'high',
  description:
    'Flags binary media assets larger than the configured threshold (default 2 MB) committed inside `public/`.',
  costImpact:
    'Serving large videos, WAVs, or uncompressed images from `public/` burns expensive CDN bandwidth / Fast Origin Transfer on every visitor load.',
  defaultFix:
    'Offload large media to low-egress object storage (Cloudflare R2, S3 + CloudFront, or compressed WebP/AVIF/MP4 streaming) instead of `public/`.',
  matchFile: (p) => /(?:^|\/)public\//i.test(p) && MEDIA_EXT_PATTERN.test(p),
  check(ctx) {
    const sizeBytes = ctx.file.sizeBytes;
    if (typeof sizeBytes !== 'number') return;

    const maxBytes = ctx.config.publicAssetMaxMB * 1024 * 1024;
    if (sizeBytes > maxBytes) {
      const sizeMB = (sizeBytes / (1024 * 1024)).toFixed(2);
      ctx.report({
        line: 1,
        message: `Static asset \`${ctx.file.path}\` is ${sizeMB} MB (exceeds ${ctx.config.publicAssetMaxMB} MB threshold for \`public/\`).`,
      });
    }
  },
};
