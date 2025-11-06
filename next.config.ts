import type { NextConfig } from "next";
import withPWA from 'next-pwa';

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: ['localhost:3000',
      '192.168.219.198:3000','local-origin.dev', '*.local-origin.dev'],
  async headers() {
    return [
      // 1. 모든 경로에 적용되는 보안 헤더
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff', // MIME 스니핑 방지
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY', // Clickjacking 공격 방지 (프레임 내 로드 거부)
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin', // Referer 정보 전송 정책
          },
        ],
      },
      // 2. Service Worker 파일에 대한 특별 헤더 설정
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Content-Type',
            value: 'application/javascript; charset=utf-8', // 정확한 MIME 타입 지정
          },
          {
            key: 'Cache-Control',
            // Service Worker는 브라우저가 매번 업데이트를 확인하도록 캐시를 엄격하게 관리해야 합니다.
            value: 'no-cache, no-store, must-revalidate', 
          },
          // ⚠️ CSP 설정은 신중하게 검토하고 환경에 맞게 조정해야 합니다.
          // 일반적으로 'self'와 'unsafe-eval' (webpack 필요 시)이 포함될 수 있습니다.
          {
            key: 'Content-Security-Policy',
            value: "default-src 'self'; script-src 'self'", 
          },
        ],
      },
    ];
  },
};

const pwaConfig = withPWA({
  dest: 'public',
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === 'development',
});

export default pwaConfig(nextConfig);
