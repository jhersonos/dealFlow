import crypto from 'node:crypto';

type VerifySignatureOptions = {
  clientSecret: string;
  method: string;
  requestUri: string;
  body: string;
  signature?: string;
  timestamp?: string;
};

export function verifyHubSpotSignature({
  clientSecret,
  method,
  requestUri,
  body,
  signature,
  timestamp
}: VerifySignatureOptions): boolean {
  if (!signature || !timestamp) {
    return false;
  }

  const source = `${method}${requestUri}${body}${timestamp}`;
  const expected = crypto
    .createHmac('sha256', clientSecret)
    .update(source, 'utf8')
    .digest('base64');

  return crypto.timingSafeEqual(
    Buffer.from(expected, 'utf8'),
    Buffer.from(signature, 'utf8')
  );
}