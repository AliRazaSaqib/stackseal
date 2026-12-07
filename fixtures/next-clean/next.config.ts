const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];
export default {
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};
